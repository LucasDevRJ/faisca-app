import { z } from 'zod';

export const practicePrivacyAcceptanceSchema = z.strictObject({
  version: z.string().min(1).max(32),
  accepted: z.literal(true),
});
