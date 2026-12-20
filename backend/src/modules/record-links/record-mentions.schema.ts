import { z } from 'zod';
import { linkedRecordTypeSchema } from './record-links.schema.js';

export const RECORD_MENTIONS_MAX = 50;
export const recordMentionsSchema = z.array(z.strictObject({
  field: z.string().min(1).max(32),
  offset: z.int().min(0).max(10000),
  targetType: linkedRecordTypeSchema,
  targetId: z.uuid(),
})).max(RECORD_MENTIONS_MAX).optional();

export type RecordMentionInput = NonNullable<z.infer<typeof recordMentionsSchema>>[number];
