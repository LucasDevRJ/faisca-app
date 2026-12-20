import { z } from 'zod';
import { recordMentionsSchema } from '../record-links/record-mentions.schema.js';
import {
  externalLinkKindSchema,
  externalLinkSensitiveReasonSchema,
  externalLinkSensitiveSchema,
  externalLinksSchema,
  externalVideoUrlSchema,
  LINK_KIND_REFINE,
  LINKS_OR_SINGLE_LINK_REFINE,
  REASON_NEEDS_WARNING_REFINE,
  SENSITIVE_NEEDS_LINK_REFINE,
} from '../../lib/external-video.js';
import { LIST_MAX_DAYS, THERAPIST_LIST_MAX_DAYS, listQuerySchema } from '../activities/activities.schema.js';

// Limite da DEC-042, em 5000 pela DEC-053. O mesmo valor está no CHECK do banco.
export const TEXT_MAX = 5000;
// Teto de episódios de tensão por conta (DEC-123).
export const TENSION_EPISODES_MAX = 5000;

function textSchema(emptyMessage: string) {
  return z
    .string()
    .trim()
    .min(1, { error: emptyMessage })
    .max(TEXT_MAX, { error: `Este campo pode ter até ${TEXT_MAX} caracteres.` });
}

const dateSchema = z.iso.date({ error: 'Informe uma data válida (AAAA-MM-DD).' });

// Hora no relógio de São Paulo, sem segundos. null ou ausente = sem horário.
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Informe uma hora válida (HH:MM).' })
  .nullable();

const scoreSchema = z
  .int({ error: 'A nota precisa ser um número inteiro.' })
  .min(0, { error: 'A nota vai de 0 a 10.' })
  .max(10, { error: 'A nota vai de 0 a 10.' });

const fields = {
  episodeDate: dateSchema,
  episodeTime: timeSchema,
  situation: textSchema('Conte o que estava acontecendo.'),
  externalVideoUrl: externalVideoUrlSchema,
  externalLinkKind: externalLinkKindSchema,
  externalLinkSensitive: externalLinkSensitiveSchema,
  externalLinkSensitiveReason: externalLinkSensitiveReasonSchema,
  externalLinks: externalLinksSchema,
  tensionLevel: scoreSchema,
  vocalizeUrge: scoreSchema,
  behavior: textSchema('Conte o que você fez.'),
  consequence: textSchema('Conte o que aconteceu depois.'),
};

// Tudo obrigatório, menos a hora (SPEC) e os links. Os links vêm em externalLinks, até 3 (DEC-185);
// os campos de um link só (DEC-176, DEC-180, DEC-181) continuam aceitos para o app ainda não
// atualizado, mas não junto com a lista. Objetos estritos: campo a mais é 400.
export const createTensionEpisodeSchema = z
  .strictObject({
    ...fields,
    episodeTime: fields.episodeTime.optional(),
    externalVideoUrl: fields.externalVideoUrl.optional(),
    externalLinkKind: fields.externalLinkKind.optional(),
    externalLinkSensitive: fields.externalLinkSensitive.optional(),
    externalLinkSensitiveReason: fields.externalLinkSensitiveReason.optional(),
    externalLinks: fields.externalLinks.optional(),
    repeatFromId: z.uuid().optional(),
    mentions: recordMentionsSchema,
  })
  .refine(LINKS_OR_SINGLE_LINK_REFINE.check, LINKS_OR_SINGLE_LINK_REFINE.params)
  .refine(LINK_KIND_REFINE.check, LINK_KIND_REFINE.params)
  .refine(SENSITIVE_NEEDS_LINK_REFINE.check, SENSITIVE_NEEDS_LINK_REFINE.params)
  .refine(REASON_NEEDS_WARNING_REFINE.check, REASON_NEEDS_WARNING_REFINE.params);

// Na edição, manda só o que mudou. episodeTime: null apaga a hora. externalLinks substitui a lista
// inteira ([] apaga todos, DEC-185). No formato de um link só, a mudança vale para o primeiro link:
// externalVideoUrl: null o apaga com o tipo, o aviso e o motivo; externalLinkKind: null apaga só o
// tipo (DEC-180); externalLinkSensitive: false apaga o aviso e o motivo (DEC-181).
export const updateTensionEpisodeSchema = z
  .strictObject({
    episodeDate: fields.episodeDate.optional(),
    episodeTime: fields.episodeTime.optional(),
    situation: fields.situation.optional(),
    externalVideoUrl: fields.externalVideoUrl.optional(),
    externalLinkKind: fields.externalLinkKind.optional(),
    externalLinkSensitive: fields.externalLinkSensitive.optional(),
    externalLinkSensitiveReason: fields.externalLinkSensitiveReason.optional(),
    externalLinks: fields.externalLinks.optional(),
    tensionLevel: fields.tensionLevel.optional(),
    vocalizeUrge: fields.vocalizeUrge.optional(),
    behavior: fields.behavior.optional(),
    consequence: fields.consequence.optional(),
    mentions: recordMentionsSchema,
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    error: 'Nada para alterar.',
  })
  .refine(LINKS_OR_SINGLE_LINK_REFINE.check, LINKS_OR_SINGLE_LINK_REFINE.params);

// Mesmos tetos das atividades e do RPD: 42 dias para o paciente, 92 para a terapeuta (DEC-033).
export const listTensionEpisodesQuerySchema = listQuerySchema(LIST_MAX_DAYS);
export const therapistTensionEpisodesQuerySchema = listQuerySchema(THERAPIST_LIST_MAX_DAYS);

export const tensionEpisodeIdSchema = z.object({ id: z.uuid({ error: 'Registro inválido.' }) });

export type CreateTensionEpisodeInput = z.infer<typeof createTensionEpisodeSchema>;
export type UpdateTensionEpisodeInput = z.infer<typeof updateTensionEpisodeSchema>;
export type ListTensionEpisodesQuery = z.infer<typeof listTensionEpisodesQuerySchema>;
