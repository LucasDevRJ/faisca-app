import { z } from 'zod';

export const HELP_CONSENT_VERSION = 'help-2026-11-27';
export const helpQuestionSchema = z.strictObject({
  question: z.string().trim().min(3).max(500),
  consentVersion: z.literal(HELP_CONSENT_VERSION),
  accepted: z.literal(true),
});
// Motivo escolhido pela IA numa lista fixa (DEC-150, DEC-151 e DEC-162). Sem fonte, o servidor mostra
// a frase aprovada do motivo; o modelo nunca escreve o texto exibido.
export const HELP_REASONS = ['guia', 'ambigua', 'sem-guia', 'clinico', 'fora-do-app', 'saudacao', 'agradecimento'] as const;
// Cumprimento ou agradecimento que vem junto de outra intenção: só escolhe a abertura fixa (DEC-162).
export const HELP_SOCIAL = ['nenhum', 'saudacao', 'agradecimento'] as const;
// Tema do assunto fora do app: só escolhe a frase fixa do limite (DEC-162).
export const HELP_OFF_TOPICS = ['outro-app', 'tarefa', 'geral'] as const;
export const helpAnswerSchema = z.object({
  sources: z.array(z.string().min(1).max(80)).max(4),
  reason: z.enum(HELP_REASONS).default('sem-guia'),
  social: z.enum(HELP_SOCIAL).default('nenhum'),
  topic: z.enum(HELP_OFF_TOPICS).default('geral'),
});
export type HelpQuestion = z.infer<typeof helpQuestionSchema>;
// Entrada do provedor: sem motivo, vale "sem-guia" (respostas antigas e testes).
export type HelpAnswer = z.input<typeof helpAnswerSchema>;
