import { z } from 'zod';
import type { SharedArea } from '../../generated/prisma/client.js';
import type { PrivacyArea } from '../auth/privacy.js';

// As caixas de compartilhamento continuam independentes, inclusive as duas de remédio.
export const REPORT_AREAS = [
  'ACTIVITIES', 'THOUGHT_RECORDS', 'TENSION_EPISODES', 'ACTIONS', 'PLANS',
  'TASKS', 'SLEEP_MOOD', 'MEDICATION', 'ABOUT_ME', 'MEDICATIONS',
] as const satisfies readonly SharedArea[];
export type ReportArea = (typeof REPORT_AREAS)[number];

export const REPORT_AREA_INFO: Record<ReportArea, { label: string; privacy?: PrivacyArea }> = {
  ACTIVITIES: { label: 'Atividades' },
  THOUGHT_RECORDS: { label: 'Pensamentos', privacy: 'thoughtRecords' },
  TENSION_EPISODES: { label: 'Tensão', privacy: 'tensionEpisodes' },
  ACTIONS: { label: 'Ação', privacy: 'actions' },
  PLANS: { label: 'Meus Planos', privacy: 'plans' },
  TASKS: { label: 'Tarefas', privacy: 'tasks' },
  SLEEP_MOOD: { label: 'Sono e humor', privacy: 'sleepMood' },
  MEDICATION: { label: 'Remédio do dia', privacy: 'medication' },
  ABOUT_ME: { label: 'Sobre mim', privacy: 'aboutMe' },
  MEDICATIONS: { label: 'Remédios e o que sinto', privacy: 'medications' },
};

export const reportQuerySchema = z.strictObject({
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  areas: z.string().max(160).transform((value) => value.split(',')).pipe(
    z.array(z.enum(REPORT_AREAS)).min(1).max(REPORT_AREAS.length).refine((areas) => new Set(areas).size === areas.length),
  ),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;
