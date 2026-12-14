import { skipToken, useQuery } from '@tanstack/react-query';
import { getApiError } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { fetchPracticeNotice, practiceKey } from './practice-api';

export function usePracticeNotice() {
  const { data: user } = useSession();
  return useQuery({
    queryKey: [...practiceKey(user?.id), 'notice'],
    queryFn: user?.profiles.therapist ? ({ signal }) => fetchPracticeNotice(signal) : skipToken,
    retry: false,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) => query.state.status === 'success' ? 30_000 : false,
  });
}

export function needsPracticeTwoFactor(error: unknown) {
  return getApiError(error).code === 'PRACTICE_TWO_FACTOR_REQUIRED';
}
