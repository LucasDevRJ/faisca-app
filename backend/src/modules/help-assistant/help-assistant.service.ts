import { prisma } from '../../lib/prisma.js';
import { dateOnlyToDate, todayInAppZone } from '../../lib/dates.js';
import { AppError } from '../../errors/app-error.js';
import {
  activeHelpGuide,
  HELP_AMBIGUOUS,
  HELP_GUIDE_INTRO,
  HELP_GUIDE_VERSION,
  HELP_NO_SOURCE,
  HELP_OFF_TOPIC,
  HELP_SOCIAL_OPENING,
  type HelpGuideSection,
} from './help-guide.js';
import { helpAnswerSchema, type HelpQuestion } from './help-assistant.schema.js';
import type { HelpProvider } from './help-provider.js';

// Na mensagem ambígua, no máximo três assuntos possíveis viram links (DEC-162).
const MAX_AMBIGUOUS_OPTIONS = 3;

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
      const sourceIds = result.reason === 'clinico' ? [] : [...new Set(result.sources)];
      const guide = activeHelpGuide();
      // Confere todos os ids recebidos antes de cortar as opções da dúvida ambígua (DEC-150).
      const checked = sourceIds.map((id) => {
        const section = guide.find((item) => item.id === id);
        if (!section) throw new AppError(503, 'HELP_INVALID_SOURCE', 'Não consegui conferir essa resposta no guia. Tente perguntar de outro jeito ou abra o guia Como funciona.');
        return section;
      });
      const sections = result.reason === 'ambigua' ? checked.slice(0, MAX_AMBIGUOUS_OPTIONS) : checked;
      const sources = sections.map((section) => ({ title: section.title, href: `/como-funciona#${section.id}` }));
      return { answer: composeAnswer(result, sections), sources, guideVersion: HELP_GUIDE_VERSION };
    },
  };
}

type HelpAnswerResult = ReturnType<typeof helpAnswerSchema.parse>;
type Section = HelpGuideSection;

// Exibir só orientações aprovadas do guia impede que texto livre do modelo introduza passos
// inventados ou recomendações clínicas mesmo quando ele aponta uma fonte válida. A IA só escolhe
// motivo, abertura e tema, e cada um leva a uma frase aprovada (DEC-150, DEC-151 e DEC-162).
function composeAnswer({ reason, social, topic }: HelpAnswerResult, sections: Section[]): string {
  // Ambígua: as seções possíveis aparecem só como links, sem os trechos.
  if (reason === 'ambigua') {
    return HELP_SOCIAL_OPENING[social] + (sections.length ? HELP_AMBIGUOUS.comOpcoes : HELP_AMBIGUOUS.semOpcoes);
  }
  if (sections.length) return [HELP_GUIDE_INTRO[social], ...sections.map((section) => section.text)].join('\n\n');
  // A frase de cumprimento e a de agradecimento já são a resposta inteira: sem abertura repetida.
  if (reason === 'saudacao' || reason === 'agradecimento') return HELP_NO_SOURCE[reason];
  const phrase = reason === 'fora-do-app' ? HELP_OFF_TOPIC[topic] : HELP_NO_SOURCE[reason === 'guia' ? 'sem-guia' : reason];
  return HELP_SOCIAL_OPENING[social] + phrase;
}
