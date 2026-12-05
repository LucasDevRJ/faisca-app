import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SESSION_QUERY_KEY, useSession } from '../auth/use-session';
import type { SessionUser } from '../auth/auth-api';
import { fetchTipsState, markTipSeen, setTipsDisabled, type TipId, type TipsState } from './tips-api';

export function tipsQueryKey(userId: string | undefined) {
  return ['tips', userId] as const;
}

export function useTipsState(enabled: boolean) {
  const { data: user } = useSession();
  return useQuery({
    queryKey: tipsQueryKey(user?.id),
    queryFn: ({ signal }) => fetchTipsState(signal),
    enabled: Boolean(user?.id) && enabled,
    staleTime: 60_000,
    retry: false,
  });
}

export function useMarkTipSeen() {
  const queryClient = useQueryClient();
  const { data: user } = useSession();
  return useMutation({
    mutationFn: (tipId: TipId) => markTipSeen(tipId),
    onSuccess: ({ tipId }) => {
      if (!user?.id) return;
      queryClient.setQueryData<TipsState | undefined>(tipsQueryKey(user.id), (prev) =>
        prev
          ? {
              ...prev,
              seenToday: true,
              seenTips: prev.seenTips.includes(tipId) ? prev.seenTips : [...prev.seenTips, tipId],
            }
          : prev,
      );
    },
  });
}

export function useSetTipsDisabled() {
  const queryClient = useQueryClient();
  const { data: user } = useSession();
  return useMutation({
    mutationFn: (disabled: boolean) => setTipsDisabled(disabled),
    onSuccess: ({ disabled }) => {
      queryClient.setQueryData<SessionUser | null>(SESSION_QUERY_KEY, (prev) =>
        prev ? { ...prev, tipsDisabled: disabled } : prev,
      );
      if (user?.id) {
        queryClient.setQueryData<TipsState | undefined>(tipsQueryKey(user.id), (prev) =>
          prev ? { ...prev, disabled } : prev,
        );
      }
    },
  });
}
