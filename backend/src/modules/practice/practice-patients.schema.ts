import { z } from 'zod';
import { practiceAmountCents } from './practice-finance.schema.js';

export const practicePatientIdSchema = z.uuid();
export const practicePatientsQuery = z.strictObject({ archived: z.literal('true').optional() });

const singleLine = (max: number) => z.string().trim().min(1).max(max)
  .regex(/^[^\p{Cc}]*$/u, { error: 'Use texto em uma única linha.' });

export const practicePatientSchema = z.strictObject({
  name: singleLine(120),
  contact: singleLine(160).nullable().optional(),
  observation: z.string().trim().min(1).max(300)
    .refine((value) => !value.includes('\0'), { error: 'A observação tem um caractere inválido.' }).nullable().optional(),
  // Valor padrão da sessão em centavos (DEC-177), usado nos lançamentos a receber.
  sessionFeeCents: practiceAmountCents.nullable().optional(),
});

export const practicePatientUpdateSchema = practicePatientSchema.partial()
  .refine((data) => Object.keys(data).length > 0);

export const practicePatientLinkSchema = z.strictObject({ linkId: z.uuid().nullable() });

export type PracticePatientInput = z.infer<typeof practicePatientSchema>;
export type PracticePatientUpdate = z.infer<typeof practicePatientUpdateSchema>;
