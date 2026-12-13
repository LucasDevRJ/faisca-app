import { AppError } from '../../errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { dateOnlyToDate, dateToDateOnly, todayInAppZone } from '../../lib/dates.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { coversArea } from '../auth/privacy.js';
import {
  JOURNEY_KEEP_PER_USER,
  JOURNEY_MIN_AREAS,
  JOURNEY_MIN_DAYS_BETWEEN,
  JOURNEY_MIN_MONTHS,
  JOURNEY_MIN_RECORDS,
  JOURNEY_MIN_SPAN_DAYS,
  JOURNEY_PROMPT_VERSION,
  JOURNEY_STALE_GENERATING_MS,
} from './ai-journey.config.js';
import type { JourneyProvider } from './ai-journey.provider.js';
import {
  existingJourneySourceKeys,
  journeySourceKey,
  loadJourneyDataset,
  selectJourneyRecords,
  truncateAboutMe,
} from './ai-journey.records.js';
import type {
  JourneyBase,
  JourneyContent,
  JourneySourceRef,
  JourneyStateResponse,
  MonthlyMetricPoint,
  PublicJourneyAnalysis,
} from './ai-journey.schema.js';
import { validateJourney } from './ai-journey.validate.js';

// Minha jornada com IA (DEC-173): contexto estritamente de paciente (sempre req.user.id).
// Nenhuma profissional vê, dispara ou altera — sem exceção nova à Regra 1.

type Db = Prisma.TransactionClient | typeof prisma;

export type AiJourneyOptions = {
  enabled: boolean;
  provider: JourneyProvider | null;
  monthlyLimit: number;
  now?: () => Date;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function monthKeyInAppZone(now: Date): string {
  return todayInAppZone(now).slice(0, 7);
}

function sourcesOf(content: JourneyContent | null): JourneySourceRef[] {
  if (!content) return [];
  return [...content.sections.flatMap((s) => s.items.flatMap((item) => item.sources)), ...content.sensitive];
}

function withoutDeletedSources(content: JourneyContent, existing: Set<string>): JourneyContent {
  const exists = (ref: JourneySourceRef) => existing.has(journeySourceKey(ref));
  return {
    sections: content.sections.map((section) => ({
      key: section.key,
      items: section.items.filter((item) => item.sources.every(exists)),
    })),
    sensitive: content.sensitive.filter(exists),
  };
}

function hasFindings(content: JourneyContent): boolean {
  return content.sections.some((section) => section.key !== 'LIMITES' && section.items.length > 0);
}

async function pruneUserAnalyses(db: Db, userId: string): Promise<void> {
  const keep = await db.patientJourneyAnalysis.findMany({
    where: { userId, status: { not: 'GERANDO' } },
    orderBy: { createdAt: 'desc' },
    take: JOURNEY_KEEP_PER_USER,
    select: { id: true },
  });
  await db.patientJourneyAnalysis.deleteMany({
    where: { userId, status: { not: 'GERANDO' }, id: { notIn: keep.map((a) => a.id) } },
  });
}

async function expireStaleGenerating(userId: string, now: Date): Promise<void> {
  const cutoff = new Date(now.getTime() - JOURNEY_STALE_GENERATING_MS);
  await prisma.patientJourneyAnalysis.updateMany({
    where: { userId, status: 'GERANDO', createdAt: { lt: cutoff } },
    data: { status: 'FALHOU' },
  });
}

// Reserva atômica de uma chamada no teto mensal global (DEC-173).
async function reserveMonthlyCall(month: string, monthlyLimit: number): Promise<boolean> {
  if (monthlyLimit <= 0) return false;
  return prisma.$transaction(async (tx) => {
    await tx.aiJourneyUsage.upsert({
      where: { month },
      create: { month, calls: 0 },
      update: {},
    });
    const updated = await tx.aiJourneyUsage.updateMany({
      where: { month, calls: { lt: monthlyLimit } },
      data: { calls: { increment: 1 } },
    });
    return updated.count === 1;
  });
}

function nextAvailableFrom(lastGeneratedAt: Date | null, now: Date): string | null {
  if (!lastGeneratedAt) return null;
  const next = new Date(lastGeneratedAt.getTime() + JOURNEY_MIN_DAYS_BETWEEN * DAY_MS);
  return next.getTime() > now.getTime() ? next.toISOString() : null;
}

export function createAiJourneyService({ enabled, provider, monthlyLimit, now = () => new Date() }: AiJourneyOptions) {
  return {
    async setConsent(userId: string, privacyVersion: string | null, consent: boolean) {
      if (!consent) {
        await prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: userId },
            data: { aiJourneyConsentAt: null },
          });
          await tx.patientJourneyAnalysis.deleteMany({ where: { userId } });
        });
        return { consented: false };
      }

      if (!enabled) {
        throw new AppError(409, 'AI_JOURNEY_UNAVAILABLE', 'A leitura Minha jornada com IA ainda não está disponível.');
      }
      if (!coversArea(privacyVersion, 'aiJourney')) {
        throw new AppError(
          403,
          'PRIVACY_CONSENT_REQUIRED',
          'Para usar a Minha jornada com IA, leia e aceite a versão atual do aviso de privacidade.',
        );
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { aiJourneyConsentAt: true },
      });
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Conta não encontrada.');

      if (!user.aiJourneyConsentAt) {
        await prisma.user.update({
          where: { id: userId },
          data: { aiJourneyConsentAt: now() },
        });
      }
      return { consented: true };
    },

    async getState(userId: string, privacyVersion: string | null): Promise<JourneyStateResponse> {
      const privacyAccepted = coversArea(privacyVersion, 'aiJourney');
      if (!enabled) {
        return {
          enabled: false,
          consented: false,
          privacyAccepted,
          generating: false,
          cooldownDays: JOURNEY_MIN_DAYS_BETWEEN,
          nextAvailableAt: null,
          analyses: [],
        };
      }

      const currentNow = now();
      await expireStaleGenerating(userId, currentNow);

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { aiJourneyConsentAt: true },
      });
      const consented = Boolean(user?.aiJourneyConsentAt);

      if (!consented || !privacyAccepted) {
        return {
          enabled: true,
          consented,
          privacyAccepted,
          generating: false,
          cooldownDays: JOURNEY_MIN_DAYS_BETWEEN,
          nextAvailableAt: null,
          analyses: [],
        };
      }

      const rows = await prisma.patientJourneyAnalysis.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: JOURNEY_KEEP_PER_USER + 2,
      });

      const generating = rows.some((r) => r.status === 'GERANDO');
      const lastReady = rows.find((r) => r.status === 'PRONTA' && r.generatedAt !== null);
      const nextAvailableAt = nextAvailableFrom(lastReady?.generatedAt ?? null, currentNow);

      const nonGenerating = rows.filter((r) => r.status !== 'GERANDO').slice(0, JOURNEY_KEEP_PER_USER);
      const contents = nonGenerating.map((r) => (r.content as JourneyContent | null) ?? null);
      const existing = await existingJourneySourceKeys(userId, contents.flatMap(sourcesOf));

      const analyses: PublicJourneyAnalysis[] = [];
      for (let i = 0; i < nonGenerating.length; i++) {
        const row = nonGenerating[i]!;
        const rawContent = contents[i];
        if (row.status === 'PRONTA' && rawContent) {
          const cleaned = withoutDeletedSources(rawContent, existing);
          if (!hasFindings(cleaned)) {
            analyses.push({
              id: row.id,
              periodFrom: dateToDateOnly(row.periodFrom),
              periodTo: dateToDateOnly(row.periodTo),
              status: 'BASE_INSUFICIENTE',
              generatedAt: row.generatedAt?.toISOString() ?? null,
              base: (row.base as JourneyBase | null) ?? null,
              monthlyMetrics: (row.monthlyMetrics as MonthlyMetricPoint[] | null) ?? null,
              content: null,
            });
            continue;
          }
          analyses.push({
            id: row.id,
            periodFrom: dateToDateOnly(row.periodFrom),
            periodTo: dateToDateOnly(row.periodTo),
            status: 'PRONTA',
            generatedAt: row.generatedAt?.toISOString() ?? null,
            base: (row.base as JourneyBase | null) ?? null,
            monthlyMetrics: (row.monthlyMetrics as MonthlyMetricPoint[] | null) ?? null,
            content: cleaned,
          });
        } else {
          analyses.push({
            id: row.id,
            periodFrom: dateToDateOnly(row.periodFrom),
            periodTo: dateToDateOnly(row.periodTo),
            status: row.status === 'BASE_INSUFICIENTE' ? 'BASE_INSUFICIENTE' : 'FALHOU',
            generatedAt: row.generatedAt?.toISOString() ?? null,
            base: (row.base as JourneyBase | null) ?? null,
            monthlyMetrics: (row.monthlyMetrics as MonthlyMetricPoint[] | null) ?? null,
            content: null,
          });
        }
      }

      return {
        enabled: true,
        consented: true,
        privacyAccepted: true,
        generating,
        cooldownDays: JOURNEY_MIN_DAYS_BETWEEN,
        nextAvailableAt,
        analyses,
      };
    },

    async generate(userId: string, privacyVersion: string | null): Promise<{ analysis: PublicJourneyAnalysis }> {
      if (!enabled || !provider) {
        throw new AppError(409, 'AI_JOURNEY_UNAVAILABLE', 'A leitura Minha jornada com IA ainda não está disponível.');
      }
      if (!coversArea(privacyVersion, 'aiJourney')) {
        throw new AppError(
          403,
          'PRIVACY_CONSENT_REQUIRED',
          'Para usar a Minha jornada com IA, leia e aceite a versão atual do aviso de privacidade.',
        );
      }

      const currentNow = now();
      await expireStaleGenerating(userId, currentNow);

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { aiJourneyConsentAt: true },
      });
      if (!user?.aiJourneyConsentAt) {
        throw new AppError(
          409,
          'AI_JOURNEY_CONSENT_REQUIRED',
          'Ative a opção "Minha jornada com IA" na sua conta antes de gerar uma leitura.',
        );
      }

      const activeGenerating = await prisma.patientJourneyAnalysis.findFirst({
        where: { userId, status: 'GERANDO' },
        select: { id: true },
      });
      if (activeGenerating) {
        throw new AppError(409, 'AI_JOURNEY_GENERATING', 'Já estamos preparando sua leitura. Aguarde um instante.');
      }

      const lastReady = await prisma.patientJourneyAnalysis.findFirst({
        where: { userId, status: 'PRONTA', generatedAt: { not: null } },
        orderBy: { generatedAt: 'desc' },
        select: { generatedAt: true },
      });
      const nextAt = nextAvailableFrom(lastReady?.generatedAt ?? null, currentNow);
      if (nextAt) {
        throw new AppError(
          429,
          'AI_JOURNEY_COOLDOWN',
          'Você já gerou uma leitura recentemente. Uma nova leitura fica disponível depois de 30 dias.',
        );
      }

      // Carrega o histórico e checa a base mínima antes de reservar cota mensal ou chamar a IA.
      const dataset = await loadJourneyDataset(userId, privacyVersion, currentNow);
      const today = todayInAppZone(currentNow);
      const base: JourneyBase = {
        records: dataset.records.length,
        months: dataset.months,
        spanDays: dataset.spanDays,
        areas: dataset.areas,
        hasAboutMe: Boolean(dataset.aboutMe),
      };

      const hasMinimumBase =
        dataset.periodFrom !== null &&
        dataset.periodTo !== null &&
        dataset.spanDays >= JOURNEY_MIN_SPAN_DAYS &&
        dataset.months >= JOURNEY_MIN_MONTHS &&
        dataset.records.length >= JOURNEY_MIN_RECORDS &&
        dataset.areas.length >= JOURNEY_MIN_AREAS;

      if (!hasMinimumBase) {
        const saved = await prisma.patientJourneyAnalysis.create({
          data: {
            userId,
            periodFrom: dateOnlyToDate(dataset.periodFrom ?? today),
            periodTo: dateOnlyToDate(dataset.periodTo ?? today),
            status: 'BASE_INSUFICIENTE',
            base: base as unknown as Prisma.InputJsonValue,
            monthlyMetrics: dataset.monthlyMetrics as unknown as Prisma.InputJsonValue,
          },
        });
        await pruneUserAnalyses(prisma, userId);
        return {
          analysis: {
            id: saved.id,
            periodFrom: dateToDateOnly(saved.periodFrom),
            periodTo: dateToDateOnly(saved.periodTo),
            status: 'BASE_INSUFICIENTE',
            generatedAt: null,
            base,
            monthlyMetrics: dataset.monthlyMetrics,
            content: null,
          },
        };
      }

      const monthKey = monthKeyInAppZone(currentNow);
      const reserved = await reserveMonthlyCall(monthKey, monthlyLimit);
      if (!reserved) {
        throw new AppError(
          503,
          'AI_JOURNEY_LIMIT_REACHED',
          'O limite mensal de leituras com IA foi atingido. Tente novamente no próximo mês.',
        );
      }

      const periodFrom = dataset.periodFrom!;
      const periodTo = dataset.periodTo!;
      const pending = await prisma.patientJourneyAnalysis.create({
        data: {
          userId,
          periodFrom: dateOnlyToDate(periodFrom),
          periodTo: dateOnlyToDate(periodTo),
          status: 'GERANDO',
          base: base as unknown as Prisma.InputJsonValue,
          monthlyMetrics: dataset.monthlyMetrics as unknown as Prisma.InputJsonValue,
          promptVersion: JOURNEY_PROMPT_VERSION,
        },
      });

      const startedAt = Date.now();
      const selectedRecords = selectJourneyRecords(dataset.records, periodTo);
      const aboutMe = truncateAboutMe(dataset.aboutMe);

      try {
        const result = await provider({
          records: selectedRecords,
          aboutMe,
          monthlyMetrics: dataset.monthlyMetrics,
          from: periodFrom,
          to: periodTo,
        });

        const validation = validateJourney(result.raw, selectedRecords, aboutMe);

        // Confere novamente o consentimento antes de persistir: se o paciente desligou durante a
        // geração, descarta tudo sem gravar.
        const freshUser = await prisma.user.findUnique({
          where: { id: userId },
          select: { aiJourneyConsentAt: true },
        });
        if (!freshUser?.aiJourneyConsentAt) {
          await prisma.patientJourneyAnalysis.deleteMany({ where: { id: pending.id } });
          throw new AppError(409, 'AI_JOURNEY_CONSENT_REVOKED', 'A opção Minha jornada foi desligada durante a leitura.');
        }

        const finishedAt = now();
        const status = validation.hasFindings ? 'PRONTA' : 'BASE_INSUFICIENTE';

        const updated = await prisma.patientJourneyAnalysis.update({
          where: { id: pending.id },
          data: {
            status,
            content: status === 'PRONTA' ? (validation.content as unknown as Prisma.InputJsonValue) : undefined,
            model: result.model,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            generatedAt: status === 'PRONTA' ? finishedAt : null,
          },
        });
        await pruneUserAnalyses(prisma, userId);

        logger.info(
          {
            analysisId: updated.id,
            status,
            approved: validation.approved,
            rejected: validation.rejected,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            durationMs: Date.now() - startedAt,
          },
          'Leitura Minha jornada concluída',
        );

        return {
          analysis: {
            id: updated.id,
            periodFrom,
            periodTo,
            status,
            generatedAt: updated.generatedAt?.toISOString() ?? null,
            base,
            monthlyMetrics: dataset.monthlyMetrics,
            content: status === 'PRONTA' ? validation.content : null,
          },
        };
      } catch (err) {
        if (err instanceof AppError) throw err;
        await prisma.patientJourneyAnalysis.updateMany({
          where: { id: pending.id, status: 'GERANDO' },
          data: { status: 'FALHOU' },
        });
        logger.warn(
          { analysisId: pending.id, durationMs: Date.now() - startedAt },
          'Falha ao gerar leitura Minha jornada',
        );
        throw new AppError(
          502,
          'AI_JOURNEY_PROVIDER_FAILED',
          'Não foi possível gerar sua leitura agora. Tente novamente mais tarde.',
        );
      }
    },
  };
}
