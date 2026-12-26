import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MY_PERIOD_SUMMARY_KEY } from '../summary/use-summary';
import { READ_RECEIPTS_KEY } from '../links/use-links';
import { getApiError } from '../auth/auth-api';
import type { RecordMentionInput } from '../record-links/record-links-api';
import {
  completeActivity,
  createActivity,
  deleteActivity,
  deleteActivityPhoto,
  fetchActivities,
  markNotDone,
  setActivityHighlight,
  startActivity,
  updateActivity,
  uploadActivityPhoto,
  type Activity,
  type CompleteActivityInput,
  type CreateActivityInput,
  type UpdateActivityInput,
} from './activities-api';
import { addDays } from './week';

const ACTIVITIES_KEY = ['activities'] as const;

// Atividades de um período: a semana ou o ciclo da consulta (DEC-050).
export function useRangeActivities({ from, to }: { from: string; to: string }) {
  return useQuery({
    queryKey: [...ACTIVITIES_KEY, from, to],
    queryFn: () => fetchActivities(from, to),
  });
}

export function useWeekActivities(monday: string) {
  return useRangeActivities({ from: monday, to: addDays(monday, 6) });
}

// Erro da segunda chamada de um passo duplo (DEC-029): a primeira já gravou.
export class PartialSaveError extends Error {
  constructor(message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'PartialSaveError';
  }
}

// Texto pronto para a tela, para qualquer erro das mutations abaixo.
export function activityErrorMessage(error: unknown): string {
  return error instanceof PartialSaveError ? error.message : getApiError(error).message;
}

// Faz a segunda chamada; se ela falhar, avisa que a primeira já foi salva.
async function secondStep<T>(run: () => Promise<T>, message: string): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw new PartialSaveError(message, error);
  }
}

export type CreateRequest =
  | CreateActivityInput
  | { status: 'NAO_REALIZADA'; name: string; activityDate: string; observation?: string; mentions?: RecordMentionInput[] };

export type CompleteRequest = CompleteActivityInput & {
  activity: Activity;
  // Só para uma PLANEJADA: a vontade que falta para passar por PENDENTE.
  wantBefore?: number;
};

// Toda gravação recarrega as semanas em memória. Mesmo depois de erro, porque um passo
// duplo pode ter gravado a primeira parte.
function useActivityMutation<TInput, TOutput = unknown>(mutationFn: (input: TInput) => Promise<TOutput>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    // O "Meu resumo" (DEC-100) fica na mesma tela: recarrega junto.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ACTIVITIES_KEY }),
        queryClient.invalidateQueries({ queryKey: MY_PERIOD_SUMMARY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['record-links'] }),
      ]),
  });
}

export function useCreateActivity() {
  return useActivityMutation(async (input: CreateRequest) => {
    // A SPEC não cria direto como NAO_REALIZADA: cria planejada e marca em seguida.
    if (input.status === 'NAO_REALIZADA') {
      const { observation, mentions, ...rest } = input;
      const created = await createActivity({ ...rest, status: 'PLANEJADA' });
      return secondStep(
        () => markNotDone(created.id, observation, mentions),
        'Salvamos a atividade, mas não deu para marcar que não aconteceu. Tente de novo pelo card.',
      );
    }
    return createActivity(input);
  });
}

export function useUpdateActivity() {
  return useActivityMutation(({ id, ...input }: UpdateActivityInput & { id: string }) =>
    updateActivity(id, input),
  );
}

export function useStartActivity() {
  return useActivityMutation(({ id, wantBefore }: { id: string; wantBefore: number }) =>
    startActivity(id, wantBefore),
  );
}

export function useCompleteActivity() {
  return useActivityMutation(async ({ activity, wantBefore, ...input }: CompleteRequest) => {
    // "Conta como foi?" numa PLANEJADA: registra a vontade e conclui (DEC-029).
    if (activity.status === 'PLANEJADA') {
      if (wantBefore === undefined) throw new Error('Falta a vontade para concluir uma atividade planejada.');
      await startActivity(activity.id, wantBefore);
      return secondStep(
        () => completeActivity(activity.id, input),
        'Salvamos a vontade, mas não deu para concluir. Tente de novo pelo card.',
      );
    }
    return completeActivity(activity.id, input);
  });
}

export function useMarkNotDone() {
  return useActivityMutation(({ id, observation, mentions }: { id: string; observation?: string; mentions?: RecordMentionInput[] }) =>
    markNotDone(id, observation, mentions),
  );
}

// Destacar ou tirar o destaque (DEC-147). Recarrega também o "Lido" (DEC-117): destacar de novo
// esconde a leitura antiga até ela ler outra vez.
export function useSetActivityHighlight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, highlighted }: { id: string; highlighted: boolean }) => setActivityHighlight(id, highlighted),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ACTIVITIES_KEY }),
        queryClient.invalidateQueries({ queryKey: READ_RECEIPTS_KEY }),
      ]),
  });
}

export function useDeleteActivity() {
  return useActivityMutation((id: string) => deleteActivity(id));
}

// Fotos (DEC-103): recarregam a lista, como as outras gravações.
export function useAddActivityPhoto() {
  return useActivityMutation(({ recordId, file }: { recordId: string; file: File }) =>
    uploadActivityPhoto(recordId, file),
  );
}

export function useRemoveActivityPhoto() {
  return useActivityMutation(({ recordId, photoId }: { recordId: string; photoId: string }) =>
    deleteActivityPhoto(recordId, photoId),
  );
}
