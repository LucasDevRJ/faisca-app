import { z } from 'zod';
import { readItemSchema } from '../read-marks/read-marks.schema.js';

export const priorityBodySchema = readItemSchema.extend({ marked: z.boolean() });
export const priorityQuerySchema = z.strictObject({ archive: z.uuid().optional() });

export type PriorityInput = z.infer<typeof priorityBodySchema>;
export type PriorityQuery = z.infer<typeof priorityQuerySchema>;
