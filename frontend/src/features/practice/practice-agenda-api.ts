import { api } from '../../lib/api';

export type PracticeFrequency = 'SEMANAL' | 'QUINZENAL';
export type PracticeConsultation = {
  id: string;
  revision: number;
  startsAt: string;
  endsAt: string;
  frequency: PracticeFrequency | null;
  name: string;
  // Só para quem tem os registros de sessão (DEC-193).
  noteStatus?: 'NONE' | 'DRAFT' | 'FINAL';
  status: 'PRIVATE' | 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
};

export type PracticeSlot = { date: string; time: string; duration: number };
export type PracticeBooking = PracticeSlot & {
  practicePatientId: string;
  recurrence?: { frequency: PracticeFrequency; until: string };
};

const url = '/practice/consultations';

export async function fetchPracticeConsultations(from: string, to: string, signal?: AbortSignal) {
  const { data } = await api.get<{ consultations: PracticeConsultation[] }>(url, { params: { from, to }, signal });
  return data.consultations;
}

export async function bookPracticeConsultation(input: PracticeBooking) {
  const { data } = await api.post<{ count: number }>(url, input);
  return data.count;
}

export async function movePracticeConsultation(consultation: PracticeConsultation, input: PracticeSlot) {
  await api.patch(`${url}/${encodeURIComponent(consultation.id)}`, { ...input, revision: consultation.revision });
}

export async function cancelPracticeConsultation(consultation: PracticeConsultation) {
  await api.put(`${url}/${encodeURIComponent(consultation.id)}/cancel`, { revision: consultation.revision });
}
