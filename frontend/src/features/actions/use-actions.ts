import { useEffect, useState } from 'react';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApiError } from '../auth/auth-api';
import type { RecordMentionInput } from '../record-links/record-links-api';
import {
  createAction,
  correctAction,
  deleteAction,
  deleteActionPhoto,
  evaluateAction,
  fetchAction,
  fetchActions,
  markActionNotDone,
  updateAction,
  uploadActionPhoto,
  type CreateActionInput,
  type CorrectActionInput,
  type EvaluateActionInput,
  type UpdateActionInput,
} from './actions-api';

export const ACTIONS_KEY = ['actions'] as const;

// 403 é resposta definitiva (sem aceite do aviso ou sem acesso): tentar de novo não adianta.
function retryUnlessForbidden(failureCount: number, error: unknown) {
  return getApiError(error).status !== 403 && failureCount < 1;
}

// enabled = false enquanto a pessoa não aceitou a versão do aviso que cita a Ação.
export function useRangeActions({ from, to }: { from: string; to: string }, enabled: boolean) {
  return useQuery({
    queryKey: [...ACTIONS_KEY, 'range', from, to],
    queryFn: enabled ? () => fetchActions(from, to) : skipToken,
    retry: retryUnlessForbidden,
  });
}

export function useAction(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...ACTIONS_KEY, 'one', id],
    queryFn: enabled ? () => fetchAction(id) : skipToken,
    retry: retryUnlessForbidden,
  });
}

// Toda gravação recarrega o que estiver em memória, mesmo depois de erro (ex.: 409 de ação final).
function useActionMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => Promise.all([queryClient.invalidateQueries({ queryKey: ACTIONS_KEY }), queryClient.invalidateQueries({ queryKey: ['record-links'] })]),
  });
}

export const useCreateAction = () => useActionMutation((input: CreateActionInput) => createAction(input));
export const useUpdateAction = () =>
  useActionMutation(({ id, input }: { id: string; input: UpdateActionInput }) => updateAction(id, input));
export const useEvaluateAction = () =>
  useActionMutation(({ id, input }: { id: string; input: EvaluateActionInput }) => evaluateAction(id, input));
export const useCorrectAction = () =>
  useActionMutation(({ id, input }: { id: string; input: CorrectActionInput }) => correctAction(id, input));

export function useActionCorrectionOpen(deadline: string | null | undefined) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!deadline) return;
    const delay = Date.parse(deadline) - Date.now();
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, delay));
    return () => window.clearTimeout(timer);
  }, [deadline]);
  return Boolean(deadline && now < Date.parse(deadline));
}
export const useMarkActionNotDone = () =>
  useActionMutation(({ id, observation, mentions }: { id: string; observation?: string; mentions?: RecordMentionInput[] }) => markActionNotDone(id, observation, mentions));
export const useDeleteAction = () => useActionMutation((id: string) => deleteAction(id));
export const useAddActionPhoto = () =>
  useActionMutation(({ actionId, file }: { actionId: string; file: File }) => uploadActionPhoto(actionId, file));
export const useRemoveActionPhoto = () =>
  useActionMutation(({ actionId, photoId }: { actionId: string; photoId: string }) =>
    deleteActionPhoto(actionId, photoId),
  );
