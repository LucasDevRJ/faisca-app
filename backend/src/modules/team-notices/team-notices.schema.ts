import { z } from 'zod';

// Mural da equipe do Faísca (SPEC, "Mural da equipe"; DEC-155, #183/#400).

// O mesmo limite do CHECK da migration 20261203101200_team_notices.
export const TEAM_NOTICE_MAX_LENGTH = 2000;

// O "já vi" vai em lote quando a profissional abre a página; o teto protege a API de um pedido enorme.
export const TEAM_NOTICES_SEEN_MAX = 100;

export const teamNoticeBodySchema = z.strictObject({
  body: z
    .string({ error: 'Escreva o aviso.' })
    .trim()
    .min(1, { error: 'Escreva o aviso.' })
    .max(TEAM_NOTICE_MAX_LENGTH, { error: `O aviso pode ter até ${TEAM_NOTICE_MAX_LENGTH} caracteres.` }),
});

export const teamNoticeIdSchema = z.object({ id: z.uuid({ error: 'Aviso inválido.' }) });

export const teamNoticesSeenSchema = z.strictObject({
  ids: z
    .array(z.uuid({ error: 'Aviso inválido.' }))
    .min(1, { error: 'Escolha pelo menos um aviso.' })
    .max(TEAM_NOTICES_SEEN_MAX, { error: `Dá para marcar até ${TEAM_NOTICES_SEEN_MAX} avisos de uma vez.` })
    .refine((ids) => new Set(ids).size === ids.length, { error: 'Cada aviso aparece uma vez só.' }),
});

export type TeamNoticeBody = z.infer<typeof teamNoticeBodySchema>;
