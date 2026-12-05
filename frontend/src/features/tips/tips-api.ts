import { api } from '../../lib/api';

// Chamadas às rotas /tips da API (DEC-163, issue #153).

export type TipId =
  | 'account-appearance'
  | 'install-pwa'
  | 'search-records'
  | 'dictation'
  | 'about-me'
  | 'security-2fa'
  | 'therapist-workflow';

export type TipsState = {
  disabled: boolean;
  seenToday: boolean;
  seenTips: string[];
  signals: {
    accountAgeDays: number;
    patientRecordsCount: number;
    hasAboutMe: boolean;
    has2fa: boolean;
  };
};

export async function fetchTipsState(signal?: AbortSignal): Promise<TipsState> {
  const { data } = await api.get<TipsState>('/tips', { signal });
  return data;
}

export async function markTipSeen(tipId: TipId): Promise<{ tipId: TipId; seenToday: true }> {
  const { data } = await api.post<{ tipId: TipId; seenToday: true }>('/tips/seen', { tipId });
  return data;
}

export async function setTipsDisabled(disabled: boolean): Promise<{ disabled: boolean }> {
  const { data } = await api.put<{ disabled: boolean }>('/tips/preference', { disabled });
  return data;
}
