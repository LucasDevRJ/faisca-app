import { api } from '../../lib/api';
import { readPdfError, savePdf } from '../../lib/pdf-download';
import { getApiError } from '../auth/auth-api';
import type { SharedArea } from '../links/links-api';

export type CycleReportOptions = {
  period: { from: string; to: string; sessionDate: string | null; sessionTime: string | null; truncated: boolean };
  revision: string;
  areas: { id: SharedArea; label: string }[];
};

function path(patientId?: string) {
  return patientId ? `/therapist/patients/${patientId}/records/cycle-report` : '/records/cycle-report';
}

export async function fetchCycleReportOptions(patientId: string | undefined, signal: AbortSignal) {
  const { data } = await api.get<CycleReportOptions>(path(patientId), { signal });
  return data;
}

export async function fetchCycleReport(patientId: string | undefined, revision: string, areas: SharedArea[], signal: AbortSignal) {
  const { data } = await api.get<Blob>(`${path(patientId)}/pdf`, {
    params: { revision, areas: areas.join(',') }, responseType: 'blob', signal, timeout: 60_000,
  });
  if (data.type !== 'application/pdf') throw new Error('Resposta do PDF inválida');
  return data;
}

export async function cycleReportError(error: unknown) {
  return getApiError(await readPdfError(error));
}

export function saveCycleReport(pdf: Blob) {
  savePdf(pdf, 'faisca-registros-ciclo.pdf');
}
