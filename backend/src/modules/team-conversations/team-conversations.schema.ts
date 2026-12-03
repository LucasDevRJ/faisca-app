import { z } from 'zod';

// Conversa dentro do app entre profissional e equipe do Faísca (DEC-156, #183/#410).

export const TEAM_MESSAGE_MAX = 2000;

export const TEAM_MESSAGE_TOPICS = ['SUGESTAO', 'PROBLEMA', 'DUVIDA', 'REVISAO_TEXTOS'] as const;

export const teamMessageTopicSchema = z.enum(TEAM_MESSAGE_TOPICS, {
  error: 'Escolha o assunto da mensagem.',
});

export const teamMessageBodySchema = z
  .string({ error: 'Escreva sua mensagem.' })
  .trim()
  .min(1, 'Escreva sua mensagem.')
  .max(TEAM_MESSAGE_MAX, `A mensagem pode ter até ${TEAM_MESSAGE_MAX} caracteres.`);

export const therapistTeamMessageSchema = z
  .object({
    topic: teamMessageTopicSchema,
    body: teamMessageBodySchema,
  })
  .strict();

export const teamReplyMessageSchema = z
  .object({
    topic: teamMessageTopicSchema.optional(),
    body: teamMessageBodySchema,
  })
  .strict();

export const teamConversationPageSchema = z
  .object({
    before: z.uuid('Cursor inválido.').optional(),
  })
  .strict();

export const teamConversationSeenSchema = z
  .object({
    lastMessageId: z.uuid('Identificador de mensagem inválido.'),
  })
  .strict();

export type TherapistTeamMessageInput = z.infer<typeof therapistTeamMessageSchema>;
export type TeamReplyMessageInput = z.infer<typeof teamReplyMessageSchema>;
