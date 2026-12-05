import { z } from 'zod';
import { linkedRecordTypeSchema } from '../record-links/record-links.schema.js';

export const shareRecordSchema = z.strictObject({ recordType: linkedRecordTypeSchema, recordId: z.uuid() });
export const createRecordShareSchema = shareRecordSchema.extend({ linkId: z.uuid() });
export const recordShareIdSchema = z.uuid();

export type ShareRecord = z.infer<typeof shareRecordSchema>;
export type CreateRecordShare = z.infer<typeof createRecordShareSchema>;
