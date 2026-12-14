import { api } from '../../lib/api';
import type { SynthesisArea } from '../ai-synthesis/ai-synthesis-api';

export type JourneyRecordArea = SynthesisArea;
export type JourneySourceArea = JourneyRecordArea | 'ABOUT_ME';

export type JourneySectionKey = 'MUDOU' | 'SOBRE_MIM' | 'AJUDA' | 'TEMAS' | 'LIMITES';
export type JourneyClaimKind = 'MUDANCA' | 'SOBRE_MIM' | 'AJUDA' | 'TEMA' | 'LIMITE';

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
  key: JourneySectionKey;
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
  status: 'PRONTA' | 'BASE_INSUFICIENTE' | 'FALHOU';
  generatedAt: string | null;
  base: JourneyBase | null;
  monthlyMetrics: MonthlyMetricPoint[] | null;
  content: JourneyContent | null;
};

export type JourneyStateResponse = {
  enabled: boolean;
  consented: boolean;
  privacyAccepted: boolean;
  generating: boolean;
  cooldownDays: number;
  nextAvailableAt: string | null;
  analyses: PublicJourneyAnalysis[];
};

export async function getAiJourney(): Promise<JourneyStateResponse> {
  const { data } = await api.get<JourneyStateResponse>('/ai-journey');
  return data;
}

async function fetchJourneyCsrf(): Promise<string> {
  const { data } = await api.get<{ csrfToken: string }>('/ai-journey/csrf');
  return data.csrfToken;
}

export async function setAiJourneyConsent(consent: boolean): Promise<{ consented: boolean }> {
  const csrfToken = await fetchJourneyCsrf();
  const { data } = await api.put<{ consented: boolean }>(
    '/ai-journey/consent',
    { consent },
    { headers: { 'X-CSRF-Token': csrfToken } },
  );
  return data;
}

export async function generateAiJourney(): Promise<{ analysis: PublicJourneyAnalysis }> {
  const csrfToken = await fetchJourneyCsrf();
  const { data } = await api.post<{ analysis: PublicJourneyAnalysis }>(
    '/ai-journey/generate',
    {},
    { headers: { 'X-CSRF-Token': csrfToken }, timeout: 185_000 },
  );
  return data;
}
