import { api } from '../../lib/api';
import type { LinkedRecordType, RecordLocation } from '../record-links/record-links-api';

export type ShareRecipient = {
  linkId: string;
  name: string;
  kind: 'PSICOLOGIA' | 'PSIQUIATRIA';
  blockedReason: 'AREA_NOT_SHARED' | 'PRIVACY_REQUIRED' | 'OUTSIDE_PERIOD' | null;
};

export async function fetchShareRecipients(recordType: LinkedRecordType, recordId: string, signal?: AbortSignal) {
  const { data } = await api.get<{ recipients: ShareRecipient[] }>('/record-shares/recipients', {
    params: { recordType, recordId }, signal,
  });
  return data.recipients;
}

export async function createRecordShare(recordType: LinkedRecordType, recordId: string, linkId: string) {
  const { data } = await api.post<{ id: string }>('/record-shares', { recordType, recordId, linkId });
  return data.id;
}

export async function fetchSharedRecord(id: string, signal?: AbortSignal) {
  const { data } = await api.get<{ patientId: string; record: RecordLocation }>(`/record-shares/${encodeURIComponent(id)}`, { signal });
  return data;
}
