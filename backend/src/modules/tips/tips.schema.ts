import { z } from 'zod';
import { TIP_IDS } from './tips.catalog.js';

// Dicas discretas de recursos do app (DEC-163, issue #153).
export const tipSeenSchema = z.strictObject({
  tipId: z.enum(TIP_IDS, { error: 'Esta dica não existe.' }),
});

export const tipsPreferenceSchema = z.strictObject({
  disabled: z.boolean(),
});

export type TipSeenInput = z.infer<typeof tipSeenSchema>;
export type TipsPreferenceInput = z.infer<typeof tipsPreferenceSchema>;
