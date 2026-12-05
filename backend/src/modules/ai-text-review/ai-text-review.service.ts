import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import { dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { mentionsSensitiveTopic } from '../../lib/sensitive-topics.js';
import { REVIEWABLE_FIELD_LIMITS } from './ai-text-review.config.js';
import type { TextReviewProvider } from './ai-text-review.provider.js';
import type { TextReviewRequest } from './ai-text-review.schema.js';
import { validateLightReview } from './ai-text-review.validate.js';

export type TextReviewResponse =
  | { status: 'OK'; reviewedText: string; changed: true }
  | { status: 'NO_CHANGES'; reviewedText: string; changed: false; message: string }
  | { status: 'SKIPPED_SENSITIVE'; reviewedText: null; changed: false; message: string }
  | { status: 'REJECTED'; reviewedText: null; changed: false; message: string };

export type TextReviewLimits = {
  dailyLimit?: number;
  monthlyLimit?: number;
};

export function createAiTextReviewService(provider: TextReviewProvider, limits: TextReviewLimits = {}) {
  const dailyLimit = limits.dailyLimit ?? env.AI_TEXT_REVIEW_DAILY_LIMIT;
  const monthlyLimit = limits.monthlyLimit ?? env.AI_TEXT_REVIEW_MONTHLY_LIMIT;

  return {
    async review(userId: string, input: TextReviewRequest): Promise<TextReviewResponse> {
      // 1. Filtro local de crise ANTES de consumir cota e ANTES de chamar a OpenAI (DEC-160).
      // Regra 7: nunca vincular userId nem área clínica (field) ao acionamento do filtro de crise.
      if (mentionsSensitiveTopic(input.text)) {
        logger.info({ status: 'SKIPPED_SENSITIVE' }, 'Revisão leve mantida sem envio');
        return {
          status: 'SKIPPED_SENSITIVE',
          reviewedText: null,
          changed: false,
          message: 'Mantivemos seu texto exatamente como você escreveu.',
        };
      }

      // 2. Reserva atômica da cota diária por conta e do teto mensal global na mesma transação.
      const today = todayInAppZone();
      const day = dateOnlyToDate(today);
      const month = today.slice(0, 7);

      await prisma.$transaction(async (tx) => {
        await tx.aiTextReviewUsage.createMany({
          data: { userId, day, consentVersion: input.consentVersion },
          skipDuplicates: true,
        });
        const reservedDaily = await tx.aiTextReviewUsage.updateMany({
          where: { userId, day, count: { lt: dailyLimit } },
          data: { count: { increment: 1 }, consentVersion: input.consentVersion, consentedAt: new Date() },
        });
        if (reservedDaily.count !== 1) {
          throw new AppError(
            429,
            'AI_TEXT_REVIEW_DAILY_LIMIT',
            'Por hoje, você usou todas as revisões disponíveis. Você pode continuar escrevendo e salvando normalmente; amanhã o limite renova.',
          );
        }

        if (monthlyLimit <= 0) {
          throw new AppError(
            503,
            'AI_TEXT_REVIEW_UNAVAILABLE',
            'Não foi possível revisar agora. Você pode continuar escrevendo e salvando normalmente.',
          );
        }
        await tx.aiTextReviewMonthlyUsage.createMany({
          data: { month },
          skipDuplicates: true,
        });
        const reservedMonthly = await tx.aiTextReviewMonthlyUsage.updateMany({
          where: { month, calls: { lt: monthlyLimit } },
          data: { calls: { increment: 1 } },
        });
        if (reservedMonthly.count !== 1) {
          throw new AppError(
            503,
            'AI_TEXT_REVIEW_UNAVAILABLE',
            'Não foi possível revisar agora. Você pode continuar escrevendo e salvando normalmente.',
          );
        }

        // Remove contagens diárias com mais de 30 dias (mesma política da DEC-145).
        const cutoff = new Date(day);
        cutoff.setUTCDate(cutoff.getUTCDate() - 30);
        await tx.aiTextReviewUsage.deleteMany({ where: { userId, day: { lt: cutoff } } });
      });

      // 3. Chamada ao provedor e conferência rigorosa no servidor.
      const startedAt = Date.now();
      const result = await provider({ text: input.text, field: input.field });
      const durationMs = Date.now() - startedAt;

      const validation = validateLightReview(
        input.text,
        result.raw.reviewedText,
        REVIEWABLE_FIELD_LIMITS[input.field],
      );

      if (!validation.ok) {
        logger.info(
          {
            status: 'REJECTED',
            model: result.model,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            durationMs,
          },
          'Sugestão da revisão leve descartada pela conferência do servidor',
        );
        return {
          status: 'REJECTED',
          reviewedText: null,
          changed: false,
          message: 'Não consegui revisar sem mexer nas suas palavras. Seu texto continua como você escreveu.',
        };
      }

      if (!validation.changed) {
        logger.info(
          {
            status: 'NO_CHANGES',
            model: result.model,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            durationMs,
          },
          'Revisão leve concluída sem alterações',
        );
        return {
          status: 'NO_CHANGES',
          reviewedText: validation.text,
          changed: false,
          message: 'Seu texto já está bem claro; não sugerimos alterações.',
        };
      }

      logger.info(
        {
          status: 'OK',
          model: result.model,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          durationMs,
        },
        'Revisão leve concluída',
      );
      return {
        status: 'OK',
        reviewedText: validation.text,
        changed: true,
      };
    },
  };
}
