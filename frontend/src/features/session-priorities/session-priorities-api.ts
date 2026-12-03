import { api } from '../../lib/api';
import type { ReadInfo, ReadItem } from '../therapist/read-marks-api';

export type PriorityRecord = ReadItem & {
  date: string;
  title: string;
  parentId?: string;
  readStatus?: ReadInfo['readStatus'];
  readAt?: ReadInfo['readAt'];
};

export type SessionPriorities = {
  records: PriorityRecord[];
  history: { id: string; date: string | null }[];
  nextChangeAt: string | null;
};

export const PRIORITIES_KEY = 'session-priorities';

export async function fetchSessionPriorities(patientId?: string, archive?: string, signal?: AbortSignal) {
  const path = patientId ? `/therapist/patients/${encodeURIComponent(patientId)}/session-priorities` : '/session-priorities';
  const { data } = await api.get<SessionPriorities>(path, { params: archive ? { archive } : undefined, signal });
  return data;
}

export async function setSessionPriority(target: ReadItem, marked: boolean) {
  await api.put('/session-priorities', { ...target, marked });
}
