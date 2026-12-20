import { z } from 'zod';
import { recordMentionsSchema } from '../record-links/record-mentions.schema.js';
import { Emotion } from '../../generated/prisma/enums.js';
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

// Limites da DEC-039, com o texto em 5000 pela DEC-053. Os mesmos valores estão nos CHECKs do banco.
export const TEXT_MAX = 5000;
export const OTHER_LABEL_MAX = 50;
// Teto de registros de pensamento por conta (DEC-123).
export const THOUGHT_RECORDS_MAX = 5000;

// Ordem em que as emoções aparecem (a da lista na SPEC).
export const EMOTIONS = Object.values(Emotion);

function textSchema(emptyMessage: string) {
  return z
    .string()
    .trim()
    .min(1, { error: emptyMessage })
    .max(TEXT_MAX, { error: `Este campo pode ter até ${TEXT_MAX} caracteres.` });
}

const dateSchema = z.iso.date({ error: 'Informe uma data válida (AAAA-MM-DD).' });

const scoreSchema = z
  .int({ error: 'A nota precisa ser um número inteiro.' })
  .min(0, { error: 'A nota vai de 0 a 10.' })
  .max(10, { error: 'A nota vai de 0 a 10.' });

const emotionSchema = z
  .strictObject({
    emotion: z.enum(Emotion, { error: 'Escolha uma emoção da lista.' }),
    intensity: scoreSchema,
    // "Como me sinto agora" (DEC-054): só com a explicação alternativa.
    intensityAfter: scoreSchema.optional(),
    otherLabel: z
      .string()
      .trim()
      .min(1, { error: 'Escreva o nome da emoção.' })
      .max(OTHER_LABEL_MAX, { error: `O nome da emoção pode ter até ${OTHER_LABEL_MAX} caracteres.` })
      .optional(),
  })
  // O nome livre é só da OUTRA, e nela é obrigatório.
  .refine((value) => (value.emotion === 'OUTRA') === (value.otherLabel !== undefined), {
    error: 'O nome da emoção vai só em "outra", e nela é obrigatório.',
    path: ['otherLabel'],
  });

const emotionsSchema = z
  .array(emotionSchema)
  .min(1, { error: 'Escolha pelo menos uma emoção.' })
  .max(EMOTIONS.length)
  .refine((items) => new Set(items.map((item) => item.emotion)).size === items.length, {
    error: 'Cada emoção aparece uma vez só.',
  })
  // Reavalia todas as emoções de uma vez, ou nenhuma (DEC-054).
  .refine((items) => allOrNone(items.map((item) => item.intensityAfter)), {
    error: 'Reavalie todas as emoções, ou nenhuma.',
  });

function allOrNone(values: unknown[]): boolean {
  const filled = values.filter((value) => value !== undefined).length;
  return filled === 0 || filled === values.length;
}

const ALTERNATIVE_EMPTY = 'Escreva a explicação alternativa.';

const fields = {
  situationDate: dateSchema,
  situation: textSchema('Conte qual foi a situação.'),
  externalVideoUrl: externalVideoUrlSchema,
  externalLinkKind: externalLinkKindSchema,
  externalLinkSensitive: externalLinkSensitiveSchema,
  externalLinkSensitiveReason: externalLinkSensitiveReasonSchema,
  externalLinks: externalLinksSchema,
  automaticThought: textSchema('Conte qual pensamento veio.'),
  beliefLevel: scoreSchema,
  emotions: emotionsSchema,
  behavior: textSchema('Conte o que você fez.'),
  consequence: textSchema('Conte qual foi a consequência.'),
  alternativeExplanation: textSchema(ALTERNATIVE_EMPTY),
};

const NEEDS_ALTERNATIVE = {
  error: 'Para dizer como se sente agora, escreva a explicação alternativa.',
  path: ['emotions'],
};

// Todos os campos são obrigatórios (SPEC), menos a explicação alternativa (DEC-054) e os links. Os
// links vêm em externalLinks, até 3 (DEC-185); os campos de um link só (DEC-176, DEC-180, DEC-181)
// continuam aceitos para o app ainda não atualizado, mas não junto com a lista. Objetos estritos:
// campo a mais é 400.
export const createThoughtRecordSchema = z
  .strictObject({
    ...fields,
    externalVideoUrl: fields.externalVideoUrl.optional(),
    externalLinkKind: fields.externalLinkKind.optional(),
    externalLinkSensitive: fields.externalLinkSensitive.optional(),
    externalLinkSensitiveReason: fields.externalLinkSensitiveReason.optional(),
    externalLinks: fields.externalLinks.optional(),
    alternativeExplanation: fields.alternativeExplanation.optional(),
    repeatFromId: z.uuid().optional(),
    mentions: recordMentionsSchema,
  })
  .refine(LINKS_OR_SINGLE_LINK_REFINE.check, LINKS_OR_SINGLE_LINK_REFINE.params)
  .refine(LINK_KIND_REFINE.check, LINK_KIND_REFINE.params)
  .refine(SENSITIVE_NEEDS_LINK_REFINE.check, SENSITIVE_NEEDS_LINK_REFINE.params)
  .refine(REASON_NEEDS_WARNING_REFINE.check, REASON_NEEDS_WARNING_REFINE.params)
  .refine(
    (data) => data.alternativeExplanation !== undefined || data.emotions.every((e) => e.intensityAfter === undefined),
    NEEDS_ALTERNATIVE,
  );

// Na edição, manda só o que mudou. As emoções, se vierem, substituem a lista inteira. A
// alternativa em null apaga a alternativa e a reavaliação. externalLinks substitui a lista inteira
// ([] apaga todos, DEC-185). No formato de um link só, a mudança vale para o primeiro link:
// externalVideoUrl em null o apaga com o tipo, o aviso e o motivo; externalLinkKind em null apaga só
// o tipo (DEC-180); externalLinkSensitive em false apaga o aviso e o motivo (DEC-181).
export const updateThoughtRecordSchema = z
  .strictObject({
    situationDate: fields.situationDate.optional(),
    situation: fields.situation.optional(),
    externalVideoUrl: fields.externalVideoUrl.optional(),
    externalLinkKind: fields.externalLinkKind.optional(),
    externalLinkSensitive: fields.externalLinkSensitive.optional(),
    externalLinkSensitiveReason: fields.externalLinkSensitiveReason.optional(),
    externalLinks: fields.externalLinks.optional(),
    automaticThought: fields.automaticThought.optional(),
    beliefLevel: fields.beliefLevel.optional(),
    emotions: fields.emotions.optional(),
    behavior: fields.behavior.optional(),
    consequence: fields.consequence.optional(),
    alternativeExplanation: fields.alternativeExplanation.nullable().optional(),
    mentions: recordMentionsSchema,
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    error: 'Nada para alterar.',
  })
  .refine(LINKS_OR_SINGLE_LINK_REFINE.check, LINKS_OR_SINGLE_LINK_REFINE.params)
  .refine(
    (data) => data.alternativeExplanation !== null || !data.emotions?.some((e) => e.intensityAfter !== undefined),
    NEEDS_ALTERNATIVE,
  );

// Adicionar a alternativa depois do dia do registro (DEC-054): uma vez só, até a hora da próxima
// consulta. A reavaliação é opcional e, se vier, cobre todas as emoções do registro.
export const addAlternativeSchema = z.strictObject({
  alternativeExplanation: fields.alternativeExplanation,
  mentions: recordMentionsSchema,
  emotionsAfter: z
    .array(
      z.strictObject({
        emotion: z.enum(Emotion, { error: 'Escolha uma emoção da lista.' }),
        intensityAfter: scoreSchema,
      }),
    )
    .min(1)
    .max(EMOTIONS.length)
    .refine((items) => new Set(items.map((item) => item.emotion)).size === items.length, {
      error: 'Cada emoção aparece uma vez só.',
    })
    .optional(),
});

// Mesmos tetos das atividades: 42 dias para o paciente, 92 para a terapeuta (DEC-033).
export const listThoughtRecordsQuerySchema = listQuerySchema(LIST_MAX_DAYS);
export const therapistThoughtRecordsQuerySchema = listQuerySchema(THERAPIST_LIST_MAX_DAYS);

export const thoughtRecordIdSchema = z.object({ id: z.uuid({ error: 'Registro inválido.' }) });

export type EmotionInput = z.infer<typeof emotionSchema>;
export type CreateThoughtRecordInput = z.infer<typeof createThoughtRecordSchema>;
export type UpdateThoughtRecordInput = z.infer<typeof updateThoughtRecordSchema>;
export type ListThoughtRecordsQuery = z.infer<typeof listThoughtRecordsQuerySchema>;
export type AddAlternativeInput = z.infer<typeof addAlternativeSchema>;
