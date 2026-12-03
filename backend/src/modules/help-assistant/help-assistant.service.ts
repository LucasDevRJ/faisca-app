import { prisma } from '../../lib/prisma.js';
import { dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { AppError } from '../../errors/app-error.js';
import { HELP_ANSWER_INTRO, HELP_GUIDE, HELP_GUIDE_VERSION, HELP_NO_SOURCE } from './help-guide.js';
import { helpAnswerSchema, type HelpQuestion } from './help-assistant.schema.js';
import type { HelpProvider } from './help-provider.js';

export function createHelpAssistantService(provider: HelpProvider) {
  return {
    async ask(userId: string, input: HelpQuestion) {
      const day = dateOnlyToDate(todayInAppZone());
      // Reserva compartilhada pelas réplicas, antes da chamada. Falhas consomem tentativa.
      await prisma.$transaction(async (tx) => {
        await tx.helpAssistantUsage.createMany({
          data: { userId, day, consentVersion: input.consentVersion }, skipDuplicates: true,
        });
        const reserved = await tx.helpAssistantUsage.updateMany({
          where: { userId, day, count: { lt: 10 } },
          data: { count: { increment: 1 }, consentVersion: input.consentVersion, consentedAt: new Date() },
        });
        if (reserved.count !== 1) throw new AppError(429, 'HELP_DAILY_LIMIT', 'Por hoje, foram as 10 perguntas. Amanhã a gente continua! Enquanto isso, o guia Como funciona fica aberto para você.');
        const cutoff = new Date(day);
        cutoff.setUTCDate(cutoff.getUTCDate() - 30);
        await tx.helpAssistantUsage.deleteMany({ where: { userId, day: { lt: cutoff } } });
      });
      const result = helpAnswerSchema.parse(await provider(input.question));
      const sourceIds = result.reason === 'clinico' ? [] : result.sources;
      const sections = [...new Set(sourceIds)].map((id) => {
        const section = HELP_GUIDE.find((item) => item.id === id);
        if (!section) throw new AppError(503, 'HELP_INVALID_SOURCE', 'Não consegui conferir essa resposta no guia. Tente perguntar de outro jeito ou abra o guia Como funciona.');
        return section;
      });
      // Exibir só orientações aprovadas do guia impede que texto livre do modelo introduza
      // passos inventados ou recomendações clínicas mesmo quando ele aponta uma fonte válida.
      // Sem fonte, o motivo da IA só escolhe entre frases aprovadas (DEC-150).
      const answer = sections.length
        ? [HELP_ANSWER_INTRO, ...sections.map((section) => section.text)].join('\n\n')
        : HELP_NO_SOURCE[result.reason === 'guia' ? 'sem-guia' : result.reason];
      const sources = sections.map((section) => ({ title: section.title, href: `/como-funciona#${section.id}` }));
      return { answer, sources, guideVersion: HELP_GUIDE_VERSION };
    },
  };
}
