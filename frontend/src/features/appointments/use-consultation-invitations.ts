import { skipToken, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useSession } from '../auth/use-session';

type Invitation = { id: string; startsAt: string; professionalName: string; status: 'PENDING' | 'WITHDRAWN' };
export const CONSULTATION_INVITATIONS_PATH = '/appointments/invitations';

export function useConsultationInvitations() {
  const { data: user } = useSession();
  return useQuery({
    queryKey: ['appointments', 'invitations', user?.id],
    queryFn: user?.profiles.patient ? async ({ signal }) => {
      const { data } = await api.get<{ invitations: Invitation[] }>(CONSULTATION_INVITATIONS_PATH, { signal });
      return data.invitations;
    } : skipToken,
    gcTime: 0,
    retry: false,
    refetchOnMount: 'always',
    refetchInterval: 30_000,
  });
}
