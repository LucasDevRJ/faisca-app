import { api } from '../../lib/api';
import { formatFullDate, nowTimeInAppZone, todayInAppZone } from '../activities/week';

// Registros de sessão (DEC-193): só da psicóloga; o paciente não vê nada disso.
export type PracticeNoteKind = 'DEMANDA' | 'EVOLUCAO' | 'ENCERRAMENTO' | 'RESERVADO';
export type PracticeNoteConsultation = { id: string; startsAt: string };

export type PracticeNoteVersion = {
  version: number;
  kind: PracticeNoteKind;
  occurredOn: string;
  consultation: PracticeNoteConsultation | null;
  // null quando o texto não abriu: ele continua guardado (DEC-193).
  text: string | null;
  finalizedAt: string | null;
};

export type PracticeNote = PracticeNoteVersion & {
  id: string;
  revision: number;
  status: 'DRAFT' | 'FINAL' | 'VOID';
  voidedAt: string | null;
};

export type PracticeNoteInput = {
  kind: PracticeNoteKind;
  text: string;
  consultationId?: string;
  occurredOn?: string;
};

// O que está na janela de escrever: sem consulta (''), vale a data.
export type NoteValues = { kind: PracticeNoteKind; consultationId: string; occurredOn: string; text: string };

// O tempo vem em segundos porque o relógio do aparelho pode estar errado (DEC-196).
export type PracticeNotesAccess = { unlocked: boolean; expiresInSeconds: number };

// Os mesmos limites da API.
export const PRACTICE_NOTE_MAX_LENGTH = 20_000;
export const FIRST_NOTE_DATE = '1950-01-01';

export const noteKindLabel: Record<PracticeNoteKind, string> = {
  DEMANDA: 'Demanda e objetivos',
  EVOLUCAO: 'Evolução',
  ENCERRAMENTO: 'Encerramento',
  RESERVADO: 'Reservado',
};

export function consultationLabel({ startsAt }: { startsAt: string }) {
  const date = new Date(startsAt);
  return `${formatFullDate(todayInAppZone(date))}, ${nowTimeInAppZone(date)}`;
}

export function noteTitle({ consultation, occurredOn }: Pick<PracticeNoteVersion, 'consultation' | 'occurredOn'>) {
  return consultation ? `Consulta de ${consultationLabel(consultation)}` : formatFullDate(occurredOn);
}

export function toNoteInput({ kind, consultationId, occurredOn, text }: NoteValues): PracticeNoteInput {
  return { kind, text: text.trim(), ...(consultationId ? { consultationId } : { occurredOn }) };
}

const accessPath = '/practice/notes-access';
const listPath = (patientId: string) => `/practice/patients/${encodeURIComponent(patientId)}/notes`;
const notePath = (id: string) => `/practice/notes/${encodeURIComponent(id)}`;

export async function fetchNotesAccess(signal?: AbortSignal) {
  const { data } = await api.get<PracticeNotesAccess>(accessPath, { signal });
  return data;
}

export async function unlockNotes(password: string) {
  const { data } = await api.post<PracticeNotesAccess>(accessPath, { password });
  return data;
}

export async function renewNotesAccess() {
  const { data } = await api.put<PracticeNotesAccess>(accessPath);
  return data;
}

export async function lockNotes() {
  await api.delete(accessPath);
}

export async function fetchPracticeNotes(patientId: string, before?: string, signal?: AbortSignal) {
  const { data } = await api.get<{ notes: PracticeNote[]; next: string | null }>(listPath(patientId), {
    params: before ? { before } : {}, signal,
  });
  return data;
}

export async function fetchPracticeNote(id: string, signal?: AbortSignal) {
  const { data } = await api.get<PracticeNote & { previousVersions: PracticeNoteVersion[] }>(notePath(id), { signal });
  return data;
}

export async function createPracticeNote(patientId: string, input: PracticeNoteInput) {
  const { data } = await api.post<PracticeNote>(listPath(patientId), input);
  return data;
}

export async function savePracticeNoteDraft(id: string, input: PracticeNoteInput & { revision: number; finalize?: boolean }) {
  const { data } = await api.put<PracticeNote>(notePath(id), input);
  return data;
}

export async function deletePracticeNoteDraft(id: string, revision: number) {
  await api.delete(notePath(id), { params: { revision } });
}

export async function correctPracticeNote(id: string, input: PracticeNoteInput & { version: number }) {
  await api.post(`${notePath(id)}/corrections`, input);
}

export async function voidPracticeNote(id: string, version: number) {
  await api.put(`${notePath(id)}/void`, { version });
}
