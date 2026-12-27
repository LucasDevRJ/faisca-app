import { api } from '../../lib/api';

export type PracticeNotice = {
  version: string;
  title: string;
  sections: { heading: string; text: string }[];
  accepted: boolean;
};

export type PracticePatientItem = {
  id: string;
  name: string;
  linkStatus: 'UNLINKED' | 'ACTIVE' | 'ENDED';
};

export type PracticePatient = PracticePatientItem & {
  contact: string | null;
  observation: string | null;
  // Valor padrão da sessão, em centavos (DEC-177). Opcional.
  sessionFeeCents: number | null;
  linkedPatientId: string | null;
  // A conta tem os registros de sessão (DEC-193). Opcional enquanto a API anterior ainda estiver no ar.
  sessionNotes?: boolean;
};

export type PracticePatientInput = Pick<PracticePatient, 'name' | 'contact' | 'observation' | 'sessionFeeCents'>;
export type PracticeLink = { id: string; name: string };

const patientsPath = '/practice/patients';
const patientPath = (id: string) => `${patientsPath}/${encodeURIComponent(id)}`;

export const practiceKey = (userId?: string) => ['practice', userId] as const;
export const PRACTICE_PATIENTS_PATH = '/consultorio/pacientes';
export const practicePatientHref = (id: string) => `${PRACTICE_PATIENTS_PATH}/${encodeURIComponent(id)}`;

export async function fetchPracticeNotice(signal?: AbortSignal) {
  const { data } = await api.get<PracticeNotice>('/practice/privacy', { signal });
  return data;
}

export async function acceptPracticeNotice(version: string) {
  await api.put('/practice/privacy', { version, accepted: true });
}

export async function fetchPracticePatients(signal?: AbortSignal) {
  const { data } = await api.get<{ patients: PracticePatientItem[] }>(patientsPath, { signal });
  return data.patients;
}

export async function fetchPracticePatient(id: string, signal?: AbortSignal) {
  const { data } = await api.get<PracticePatient>(patientPath(id), { signal });
  return data;
}

export async function savePracticePatient(input: PracticePatientInput, id?: string) {
  if (id) {
    await api.patch(patientPath(id), input);
    return id;
  }
  const { data } = await api.post<{ id: string }>(patientsPath, input);
  return data.id;
}

export async function archivePracticePatient(id: string) {
  await api.put(`${patientPath(id)}/archive`);
}

export async function fetchPracticeLinks(signal?: AbortSignal) {
  const { data } = await api.get<{ links: PracticeLink[] }>('/practice/links', { signal });
  return data.links;
}

export async function setPracticePatientLink(id: string, linkId: string | null) {
  await api.put(`${patientPath(id)}/link`, { linkId });
}
