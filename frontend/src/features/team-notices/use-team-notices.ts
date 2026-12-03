import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getApiError } from '../auth/auth-api';
import {
  createTeamNotice,
  deleteTeamNotice,
  fetchTeamNotices,
  fetchTherapistTeamNotices,
  markTeamNoticesSeen,
  updateTeamNotice,
} from './team-notices-api';

// Chaves separadas: a tela de gestão da equipe e a leitura da profissional são visões distintas.
export const TEAM_NOTICES_KEY = ['team-notices', 'manage'] as const;
export const THERAPIST_TEAM_NOTICES_KEY = ['team-notices', 'therapist'] as const;

// 401/403 são respostas definitivas (sem permissão ou 2FA): tentar de novo não adianta.
function retryUnlessForbidden(failureCount: number, error: unknown) {
  const status = getApiError(error).status;
  return status !== 403 && status !== 401 && failureCount < 1;
}

// ——— Equipe ———

export function useTeamNotices(enabled: boolean) {
  return useQuery({
    queryKey: TEAM_NOTICES_KEY,
    queryFn: enabled ? fetchTeamNotices : skipToken,
    retry: retryUnlessForbidden,
  });
}

// Toda gravação recarrega as duas listas, mesmo depois de erro (ex.: aviso apagado em outro aparelho).
function useTeamNoticeMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: TEAM_NOTICES_KEY });
      void queryClient.invalidateQueries({ queryKey: THERAPIST_TEAM_NOTICES_KEY });
    },
  });
}

export const useCreateTeamNotice = () => useTeamNoticeMutation((body: string) => createTeamNotice(body));
export const useUpdateTeamNotice = () =>
  useTeamNoticeMutation(({ id, body }: { id: string; body: string }) => updateTeamNotice(id, body));
export const useDeleteTeamNotice = () => useTeamNoticeMutation((id: string) => deleteTeamNotice(id));

// ——— Profissional ———

export function useTherapistTeamNotices() {
  return useQuery({
    queryKey: THERAPIST_TEAM_NOTICES_KEY,
    queryFn: fetchTherapistTeamNotices,
    retry: retryUnlessForbidden,
  });
}

// O "já vi" não atualiza a lista em memória de propósito (DEC-080, DEC-155): o selo "Novo" continua
// durante a visita, para a profissional saber qual aviso é o novo, e some na próxima visita.
export function useMarkTeamNoticesSeen() {
  return useMutation({ mutationFn: (ids: string[]) => markTeamNoticesSeen(ids) });
}
