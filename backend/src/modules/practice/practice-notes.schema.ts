import { z } from 'zod';

// Mesmo limite do CHECK da migration, que conta o texto já cifrado (DEC-193).
export const PRACTICE_NOTE_MAX_LENGTH = 20_000;
// O detalhe do registro abre todas as versões de uma vez: o teto evita uma resposta sem tamanho.
export const PRACTICE_NOTE_MAX_VERSIONS = 50;

const day = z.iso.date().refine((date) => date >= '1950-01-01', { error: 'Confira o ano da data.' });

const fields = {
  kind: z.enum(['DEMANDA', 'EVOLUCAO', 'ENCERRAMENTO', 'RESERVADO']),
  text: z.string().trim().min(1).max(PRACTICE_NOTE_MAX_LENGTH),
  // O dia do registro vem da consulta ligada ou, sem ela, da data informada.
  consultationId: z.uuid().optional(),
  occurredOn: day.optional(),
};

const hasOneDate = ({ consultationId, occurredOn }: { consultationId?: string; occurredOn?: string }) =>
  (consultationId === undefined) !== (occurredOn === undefined);
const oneDateOnly = { error: 'Escolha a consulta ou informe a data do registro.', path: ['occurredOn'] };

// A senha da conta, com o formato das outras rotas que a conferem (DEC-196).
const password = z.string().min(1).max(200);
export const practiceNotesPassword = z.strictObject({ password });

export const practiceNoteParams = z.object({ noteId: z.uuid() });
export const practiceNotesQuery = z.strictObject({ before: z.uuid().optional() });

export const newPracticeNote = z.strictObject(fields).refine(hasOneDate, oneDateOnly);

// revision e version dizem o que a profissional estava vendo: se mudou em outra aba, a API recusa.
export const practiceNoteDraft = z.strictObject({
  ...fields,
  revision: z.int().min(1),
  finalize: z.boolean().optional(),
}).refine(hasOneDate, oneDateOnly);

export const practiceNoteCorrection = z.strictObject({ ...fields, version: z.int().min(1) }).refine(hasOneDate, oneDateOnly);
export const practiceNoteVoid = z.strictObject({ version: z.int().min(1) });
// No DELETE, a revisão vai no endereço, porque nem todo cliente envia corpo nele.
export const practiceNoteDeletion = z.strictObject({ revision: z.coerce.number().int().min(1) });

// Período pelo dia do atendimento, com as duas pontas dentro. Sem nenhuma delas, a ficha inteira (DEC-201).
const period = { from: day.optional(), to: day.optional() };
const inOrder = ({ from, to }: { from?: string; to?: string }) => !from || !to || from <= to;
const wrongOrder = { error: 'A data final deve ser igual ou posterior à inicial.', path: ['to'] };

export const practiceNotesPeriod = z.strictObject(period).refine(inOrder, wrongOrder);
export const practiceNotesPdf = z.strictObject({ ...period, type: z.enum(['COMPLETE', 'PATIENT_COPY']), password })
  .refine(inOrder, wrongOrder);

export type PracticeNotesPeriod = z.infer<typeof practiceNotesPeriod>;
export type PracticeNotesPdfInput = Omit<z.infer<typeof practiceNotesPdf>, 'password'>;
export type PracticeNoteInput = z.infer<typeof newPracticeNote>;
export type PracticeNoteDraft = z.infer<typeof practiceNoteDraft>;
export type PracticeNoteCorrection = z.infer<typeof practiceNoteCorrection>;
