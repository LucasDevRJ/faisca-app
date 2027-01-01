import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  acceptPrivacy,
  addProfile,
  changePassword,
  deleteAccount,
  fetchSession,
  getApiError,
  login,
  logoutAll,
  markAnnouncementSeen,
  setLoginAlert,
  setAnnouncementEmails,
  type SessionUser,
} from './auth-api';
import { isLockingKey, lockOnLeave } from '../practice/notes-locking';
import { clearPendingLogout } from './pending-logout';

export const SESSION_QUERY_KEY = ['session'] as const;
// Marca que a sessão terminou sem a pessoa pedir (DEC-088), para o RequireAuth levar o aviso.
export const SESSION_ENDED_KEY = ['session', 'ended'] as const;
// Marca que a pessoa pediu para sair e saiu (DEC-198): 'now', na hora, ou 'later', depois de uma saída
// pendente, quando a tela de entrar avisa. A próxima pessoa não volta para a tela em que esta estava.
export const SESSION_LEFT_KEY = ['session', 'left'] as const;

// Tudo o que é da conta fica fora da chave ['session']. Um pedido de trancar os registros de sessão que ainda
// não foi confirmado continua (DEC-200): não tem dado nenhum, e se a conta voltar ele ainda precisa valer.
function removeAccountQueries(queryClient: QueryClient) {
  lockOnLeave(queryClient);
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== SESSION_QUERY_KEY[0] && !isLockingKey(queryKey) });
}

// Tira da memória tudo o que é da conta, inclusive o que estava sendo enviado, e deixa só o estado da
// sessão. A segunda limpeza, no fim da fila, pega o que uma tela ainda montada tenha pedido de novo
// nesse meio-tempo.
export function forgetAccountData(queryClient: QueryClient) {
  const forget = () => {
    removeAccountQueries(queryClient);
    queryClient.getMutationCache().clear();
  };
  forget();
  setTimeout(forget, 0);
}

// A sessão abriu, com a senha ou com o código. Antes de mostrar a conta, limpa de novo: um salvamento
// lento de quem saiu pode ter respondido depois da limpeza da saída (DEC-198).
export function openSession(queryClient: QueryClient, user: SessionUser) {
  clearPendingLogout();
  removeAccountQueries(queryClient);
  queryClient.removeQueries({ queryKey: SESSION_ENDED_KEY, exact: true });
  queryClient.setQueryData(SESSION_QUERY_KEY, user);
}

// Troca a conta em memória pela que a API devolveu, só se ela ainda é a que está aberta: uma resposta
// atrasada não traz de volta quem já saiu nem entra no lugar de quem entrou depois.
function updateSession(queryClient: QueryClient, user: SessionUser) {
  queryClient.setQueryData<SessionUser | null>(SESSION_QUERY_KEY, (current) => (current?.id === user.id ? user : current));
}

// Quem está logado. `data` é null quando não há sessão.
export function useSession() {
  return useQuery({
    queryKey: SESSION_QUERY_KEY,
    // Sem repassar o contexto do Query: com o sinal dele, a consulta seria cancelada e refeita à toa.
    queryFn: () => fetchSession(),
    // A sessão só muda por ação da pessoa (entrar/sair); não precisa recarregar sozinha.
    staleTime: Infinity,
    retry: false,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    // A senha não fica guardada na memória do app depois do login.
    gcTime: 0,
    onSuccess: (result) => {
      // Passo do código: a sessão ainda não abriu.
      if (!('user' in result)) return;
      openSession(queryClient, result.user);
    },
  });
}

// Como ao sair (LogoutProvider): nada da conta apagada fica em memória.
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAccount,
    // A senha sai da memória do app com a janela, mesmo que a API recuse.
    gcTime: 0,
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(SESSION_QUERY_KEY, null);
    },
    // O primeiro registro de sessão foi escrito depois de a conta carregar: com ela em dia, a janela pede a
    // confirmação que faltou.
    onError: (error) => {
      if (getApiError(error).code === 'PRACTICE_NOTES_NOT_CONFIRMED') {
        void queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY, exact: true });
      }
    },
  });
}

// Como ao sair: este aparelho também sai, e nada da conta fica em memória (DEC-085).
export function useLogoutAll() {
  const queryClient = useQueryClient();
  function forget() {
    queryClient.clear();
    queryClient.setQueryData(SESSION_QUERY_KEY, null);
  }
  return useMutation({
    mutationFn: logoutAll,
    gcTime: 0,
    onSuccess: forget,
    // Sem resposta (a rede caiu), a API pode ter derrubado as sessões mesmo assim: confere de novo
    // e, sem sessão, limpa o aparelho. Senha errada e outros erros com resposta não mexem em nada.
    onError: async (error) => {
      if (getApiError(error).status !== null) return;
      const session = await fetchSession().catch(() => undefined);
      if (session === null) forget();
    },
  });
}

// A resposta já traz a conta atualizada: troca a sessão em memória sem outra ida à API.
export function useSetLoginAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: setLoginAlert,
    onSuccess: (user) => updateSession(queryClient, user),
  });
}

export function useSetAnnouncementEmails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: setAnnouncementEmails,
    onSuccess: (user) => updateSession(queryClient, user),
  });
}

// Este aparelho continua conectado (a API manda o cookie novo); a sessão em memória não muda.
export function useChangePassword() {
  return useMutation({ mutationFn: changePassword, gcTime: 0 });
}

// A resposta já traz a conta com os perfis novos: atualiza a sessão sem outra ida à API.
export function useAddProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addProfile,
    onSuccess: (user) => updateSession(queryClient, user),
  });
}

// Mesmo caso do perfil: a resposta já traz a sessão com o aceite em dia. O resto é recarregado,
// porque alguma tela pode ter recebido 403 PRIVACY_CONSENT_REQUIRED antes do aceite.
export function useAcceptPrivacy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: acceptPrivacy,
    onSuccess: (user) => {
      updateSession(queryClient, user);
      void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== SESSION_QUERY_KEY[0] });
    },
  });
}

// "Entendi" no card de Novidades: a resposta já traz a sessão sem a novidade (DEC-054).
export function useMarkAnnouncementSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markAnnouncementSeen,
    onSuccess: (user) => updateSession(queryClient, user),
  });
}

// Valida o destino depois do login (?next=...). Só caminhos internos, para ninguém
// usar o link de login do Faísca para mandar a pessoa a outro site.
export function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}
