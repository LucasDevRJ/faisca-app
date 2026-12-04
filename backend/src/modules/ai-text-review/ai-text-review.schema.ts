import { z } from 'zod';
import {
  MIN_REVIEW_CHARS,
  REVIEWABLE_FIELD_LIMITS,
  REVIEWABLE_FIELDS,
  TEXT_REVIEW_CONSENT_VERSION,
} from './ai-text-review.config.js';

// Entrada estrita (z.strictObject): recusa campos extras como userId, patientId ou recordId.
export const textReviewRequestSchema = z
  .strictObject({
    text: z
      .string()
      .trim()
      .min(MIN_REVIEW_CHARS, `Escreva pelo menos ${MIN_REVIEW_CHARS} caracteres para usar a revisão leve.`),
    field: z.enum(REVIEWABLE_FIELDS),
    consentVersion: z.literal(TEXT_REVIEW_CONSENT_VERSION),
    accepted: z.literal(true),
  })
  .superRefine((input, ctx) => {
    const max = REVIEWABLE_FIELD_LIMITS[input.field];
    if (input.text.length > max) {
      ctx.addIssue({
        code: 'too_big',
        origin: 'string',
        maximum: max,
        inclusive: true,
        path: ['text'],
        message: `Este campo pode ter até ${max} caracteres.`,
      });
    }
  });

export type TextReviewRequest = z.infer<typeof textReviewRequestSchema>;

// Saída estruturada esperada da OpenAI (JSON estrito).
export const rawTextReviewSchema = z.object({
  reviewedText: z.string(),
});

export type RawTextReview = z.infer<typeof rawTextReviewSchema>;
