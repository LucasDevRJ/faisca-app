import { skipToken, useQuery, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { getApiError } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { fetchPracticeNotice, practiceKey } from './practice-api';

// Sem resposta, muitos pedidos ou um tropeço do servidor: o que já está na tela continua valendo.
export function isPassingFailure(error: unknown) {
  const { status } = getApiError(error);
  return status === null || status === 429 || status >= 500;
}

// Uma recusa da API apaga o que estava em memória: sem isso, uma falha passageira depois dela traria de volta
// o que a tela já tinha fechado.
export async function forgetWhenRefused<T>(client: QueryClient, queryKey: QueryKey, request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (!isPassingFailure(error) && client.getQueryData(queryKey) !== undefined) client.setQueryData(queryKey, null);
    throw error;
  }
}

export function usePracticeNotice() {
  const { data: user } = useSession();
  const client = useQueryClient();
  const queryKey = [...practiceKey(user?.id), 'notice'];
  return useQuery({
    queryKey,
    queryFn: user?.profiles.therapist ? ({ signal }) => forgetWhenRefused(client, queryKey, fetchPracticeNotice(signal)) : skipToken,
    retry: false,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) => query.state.data ? 30_000 : false,
  });
}

export function needsPracticeTwoFactor(error: unknown) {
  return getApiError(error).code === 'PRACTICE_TWO_FACTOR_REQUIRED';
}
