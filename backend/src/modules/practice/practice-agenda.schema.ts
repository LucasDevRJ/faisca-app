import { z } from 'zod';
import { daysBetween } from '../../lib/dates.js';

const isoDay = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const revision = z.int().min(1);
const slot = {
  date: isoDay,
  time,
  duration: z.int().min(15).max(180),
};

export const practiceAgendaQuery = z.strictObject({ from: isoDay, to: isoDay })
  .refine(({ from, to }) => daysBetween(from, to) >= 0 && daysBetween(from, to) < 31, {
    error: 'Escolha um período de até 31 dias.',
    path: ['to'],
  });

export const practiceConsultationParams = z.object({ id: z.uuid() });

export const newPracticeConsultation = z.strictObject({
  ...slot,
  practicePatientId: z.uuid(),
  recurrence: z.strictObject({ frequency: z.enum(['SEMANAL', 'QUINZENAL']), until: isoDay }).optional(),
});

export const movePracticeConsultation = z.strictObject({ ...slot, revision });
export const cancelPracticeConsultation = z.strictObject({ revision });
export const practiceInvitationResponse = z.strictObject({ decision: z.enum(['ACCEPT', 'DECLINE']) });

export type PracticeAgendaQuery = z.infer<typeof practiceAgendaQuery>;
export type NewPracticeConsultation = z.infer<typeof newPracticeConsultation>;
export type MovePracticeConsultation = z.infer<typeof movePracticeConsultation>;
