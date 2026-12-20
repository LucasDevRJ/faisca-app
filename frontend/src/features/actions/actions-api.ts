import { api } from '../../lib/api';
import type { RecordMentionInput } from '../record-links/record-links-api';

// Chamadas às rotas /actions (DEC-051). O backend decide o dono pela sessão: o front nunca manda
// id de usuário.

// Limite da observação, igual ao da API (DEC-067; era 1000).
export const OBSERVATION_MAX = 5000;

export type ActionCategory = 'PRAZER' | 'CONEXAO' | 'REALIZACAO';
export type ActionStatus = 'PLANEJADA' | 'AVALIADA' | 'NAO_REALIZADA';

export type Action = {
  id: string;
  actionDate: string;
  name: string;
  category: ActionCategory;
  status: ActionStatus;
  expectation: number;
  pleasure: number | null;
  achievement: number | null;
  observation: string | null;
  createdAt: string;
  updatedAt: string;
  // Fotos da ação avaliada (DEC-064). photosOpen diz se ainda dá para adicionar ou remover;
  // photosDeadline é a consulta que fecha o prazo (null quando não há consulta marcada).
  photos: { id: string; createdAt: string }[];
  photosDeadline: { date: string; time: string | null } | null;
  photosOpen: boolean;
  evaluationEditableUntil?: string | null;
};

export const MAX_ACTION_PHOTOS = 10;

type Planned = { actionDate: string; name: string; category: ActionCategory; expectation: number };

// Planejar, ou registrar algo que já foi feito (já com a avaliação).
export type CreateActionInput =
  | ({ status: 'PLANEJADA' } & Planned)
  | ({ status: 'AVALIADA'; pleasure: number; achievement: number; observation?: string; mentions?: RecordMentionInput[] } & Planned);

export type UpdateActionInput = Partial<Planned>;
export type EvaluateActionInput = { pleasure: number; achievement: number; observation?: string; mentions?: RecordMentionInput[] };
export type CorrectActionInput = Planned & EvaluateActionInput;

export async function fetchActions(from: string, to: string): Promise<Action[]> {
  const { data } = await api.get<{ actions: Action[] }>('/actions', { params: { from, to } });
  return data.actions;
}

export async function fetchAction(id: string): Promise<Action> {
  const { data } = await api.get<{ action: Action }>(`/actions/${id}`);
  return data.action;
}

export async function createAction(input: CreateActionInput): Promise<Action> {
  const { data } = await api.post<{ action: Action }>('/actions', input);
  return data.action;
}

export async function updateAction(id: string, input: UpdateActionInput): Promise<Action> {
  const { data } = await api.patch<{ action: Action }>(`/actions/${id}`, input);
  return data.action;
}

export async function evaluateAction(id: string, input: EvaluateActionInput): Promise<Action> {
  const { data } = await api.post<{ action: Action }>(`/actions/${id}/evaluate`, input);
  return data.action;
}

export async function correctAction(id: string, input: CorrectActionInput): Promise<Action> {
  const { data } = await api.patch<{ action: Action }>(`/actions/${id}/evaluation`, input);
  return data.action;
}

export async function markActionNotDone(id: string, observation?: string, mentions?: RecordMentionInput[]): Promise<Action> {
  const { data } = await api.post<{ action: Action }>(`/actions/${id}/not-done`, { observation, mentions });
  return data.action;
}

export async function deleteAction(id: string): Promise<void> {
  await api.delete(`/actions/${id}`);
}

// A foto vai crua no corpo, com o tipo dela no Content-Type; a API confere pelo conteúdo.
export async function uploadActionPhoto(actionId: string, file: File): Promise<void> {
  await api.post(`/actions/${actionId}/photos`, file, { headers: { 'Content-Type': file.type } });
}

export async function deleteActionPhoto(actionId: string, photoId: string): Promise<void> {
  await api.delete(`/actions/${actionId}/photos/${photoId}`);
}

// Endereço para o <img>, que manda o cookie da sessão sozinho. base = '' (paciente) ou
// '/therapist/patients/:patientId' (terapeuta).
export function actionPhotoUrl(base: string, actionId: string, photoId: string, size: 'thumb' | 'full'): string {
  return `/api${base}/actions/${actionId}/photos/${photoId}?size=${size}`;
}
