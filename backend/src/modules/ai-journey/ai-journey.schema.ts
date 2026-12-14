import { z } from 'zod';
import type { AiJourneyStatus } from '../../generated/prisma/client.js';
import type { JourneyRecordArea, JourneySourceArea } from './ai-journey.config.js';

// Seções descritivas da leitura longitudinal para o próprio paciente (DEC-173).
export const JOURNEY_SECTIONS = ['MUDOU', 'SOBRE_MIM', 'AJUDA', 'TEMAS', 'LIMITES'] as const;
export type JourneySection = (typeof JOURNEY_SECTIONS)[number];

export const JOURNEY_CLAIM_KINDS = ['MUDANCA', 'SOBRE_MIM', 'AJUDA', 'TEMA', 'LIMITE'] as const;
export type JourneyClaimKind = (typeof JOURNEY_CLAIM_KINDS)[number];

export const JOURNEY_SECTION_KINDS: Record<JourneySection, readonly JourneyClaimKind[]> = {
  MUDOU: ['MUDANCA'],
  SOBRE_MIM: ['SOBRE_MIM'],
  AJUDA: ['AJUDA'],
  TEMAS: ['TEMA'],
  LIMITES: ['LIMITE'],
};

export const rawJourneySchema = z.object({
  itens: z.array(
    z.object({
      secao: z.enum(JOURNEY_SECTIONS),
      tipo: z.enum(JOURNEY_CLAIM_KINDS),
      texto: z.string(),
      fontes: z.array(z.string()),
    }),
  ),
  sensiveis: z.array(z.string()),
});
export type RawJourney = z.infer<typeof rawJourneySchema>;

export const setJourneyConsentSchema = z.object({
  consent: z.boolean(),
});

export const setJourneyShareSchema = z.object({
  linkId: z.string().uuid(),
  shared: z.boolean(),
});

export type ShareablePsychologistLink = {
  linkId: string;
  therapistName: string;
  shared: boolean;
};

export type JourneySourceRef = {
  area: JourneySourceArea;
  id: string;
  date: string | null;
};

export type JourneyItem = {
  kind: JourneyClaimKind;
  text: string;
  sources: JourneySourceRef[];
};

export type JourneySectionBlock = {
  key: JourneySection;
  items: JourneyItem[];
};

export type JourneyContent = {
  sections: JourneySectionBlock[];
  sensitive: JourneySourceRef[];
};

export type JourneyBase = {
  records: number;
  months: number;
  spanDays: number;
  areas: JourneyRecordArea[];
  hasAboutMe: boolean;
};

export type MonthlyMetricPoint = {
  // Formato YYYY-MM no fuso do app (usado só no servidor e no front; para a IA vai como "mes: 1, 2...").
  month: string;
  records: number;
  avgMood: number | null;
  avgSleepQuality: number | null;
  avgSleepMinutes: number | null;
  completedActivities: number;
  evaluatedActions: number;
  avgEmotionDrop: number | null;
};

export type PublicJourneyAnalysis = {
  id: string;
  periodFrom: string;
  periodTo: string;
  status: Exclude<AiJourneyStatus, 'GERANDO'>;
  generatedAt: string | null;
  base: JourneyBase | null;
  monthlyMetrics: MonthlyMetricPoint[] | null;
  content: JourneyContent | null;
};

export type JourneyStateResponse = {
  enabled: boolean;
  consented: boolean;
  privacyAccepted: boolean;
  sharePrivacyAccepted: boolean;
  generating: boolean;
  cooldownDays: number;
  nextAvailableAt: string | null;
  shareableLink: ShareablePsychologistLink | null;
  analyses: PublicJourneyAnalysis[];
};
