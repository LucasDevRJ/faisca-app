import { z } from 'zod';

export const exportScopeSchema = z.enum(['all', 'account', 'records', 'files', 'communication']);
export type ExportScope = z.infer<typeof exportScopeSchema>;

export const authorizeExportSchema = z.strictObject({
  password: z.string().min(1).max(200),
  via: z.enum(['EMAIL', 'TOTP', 'RECOVERY']).optional(),
  otp: z.string().trim().min(1).max(20).optional(),
  scope: exportScopeSchema.default('all'),
}).refine((body) => (body.via === undefined) === (body.otp === undefined), {
  error: 'Informe o jeito e o código juntos.',
});
