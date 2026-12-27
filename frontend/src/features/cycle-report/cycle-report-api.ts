import { isAxiosError } from 'axios';
import { api } from '../../lib/api';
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
  // O Axios recebe também os erros JSON como Blob quando a resposta esperada é um PDF.
  if (isAxiosError(error) && error.response?.data instanceof Blob) {
    try { error.response.data = JSON.parse(await error.response.data.text()); } catch { /* usa a mensagem genérica */ }
  }
  return getApiError(error);
}

export function saveCycleReport(pdf: Blob) {
  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'faisca-registros-ciclo.pdf';
  document.body.append(link);
  try { link.click(); } finally {
    link.remove();
    // Deixa o navegador iniciar o download antes de soltar a cópia temporária em memória.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
