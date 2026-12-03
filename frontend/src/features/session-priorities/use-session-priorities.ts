import { skipToken, useQuery } from '@tanstack/react-query';
import { useSession } from '../auth/use-session';
import { getApiError } from '../auth/auth-api';
import { THERAPIST_KEY } from '../therapist/use-therapist';
import { fetchSessionPriorities, PRIORITIES_KEY } from './session-priorities-api';

export function useSessionPriorities({ patientId, archive, enabled = true, watch = false }: {
  patientId?: string;
  archive?: string | null;
  enabled?: boolean;
  watch?: boolean;
} = {}) {
  const { data: user } = useSession();
  const baseKey = patientId ? [...THERAPIST_KEY, patientId, PRIORITIES_KEY] : [PRIORITIES_KEY, user?.id];
  const scope = archive === undefined ? ['current'] : ['archive', archive];
  return useQuery({
    queryKey: [...baseKey, ...scope],
    queryFn: user && enabled ? ({ signal }) => fetchSessionPriorities(patientId, archive ?? undefined, signal) : skipToken,
    retry: (count, error) => {
      const status = getApiError(error).status;
      return status !== 403 && status !== 404 && count < 1;
    },
    refetchInterval: watch ? ({ state }) => {
      if (!patientId && !state.data?.records.length) return false;
      if (archive) return 60_000;
      const change = Date.parse(state.data?.nextChangeAt ?? '') - Date.now();
      return change >= 0 ? Math.max(250, Math.min(change, 60_000)) : 60_000;
    } : false,
    refetchOnWindowFocus: true,
  });
}
