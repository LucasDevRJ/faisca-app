import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { fetchSession, logout } from './auth-api';
import { LogoutContext } from './logout-context';
import { LogoutScreen } from './logout-screen';
import { clearPendingLogout, hasPendingLogout, markPendingLogout } from './pending-logout';
import { forgetAccountData, SESSION_ENDED_KEY, SESSION_LEFT_KEY, SESSION_QUERY_KEY } from './use-session';

// Com a saída pendente e o app na tela, tenta sozinho neste intervalo. O evento "online" não basta: num
// Wi-Fi sem internet, ou com a API fora do ar, o aparelho nunca acha que ficou sem conexão.
const RETRY_EVERY_MS = 30_000;

type Leaving = {
  // O app abriu já com a marca de uma saída anterior.
  reopened: boolean;
  // A marca foi mesmo guardada no aparelho.
  stored: boolean;
};

// Conduz o "Sair" (DEC-198): cobre todas as telas na hora, apaga os registros da memória e só mostra a
// tela de entrar quando a sessão terminou mesmo. Enquanto não consegue, avisa que a conta continua
// aberta e tenta de novo.
export function LogoutProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState<Leaving | null>(() =>
    hasPendingLogout() ? { reopened: true, stored: true } : null,
  );
  const [stuck, setStuck] = useState(false);
  const [retry, setRetry] = useState<'idle' | 'trying' | 'failed'>('idle');
  const tryNow = useRef<() => void>(() => undefined);

  const leave = useCallback(() => {
    // Antes do pedido: se o app fechar no meio, a saída termina na próxima abertura.
    const stored = markPendingLogout();
    setStuck(false);
    setRetry('idle');
    setLeaving({ reopened: false, stored });
    // A sessão fica na memória por enquanto: é dela que vêm os ajustes de leitura desta tela.
    forgetAccountData(queryClient);
  }, [queryClient]);

  function backToAccount() {
    // Sem a marca, outra aba já resolveu a saída e pode haver outra pessoa na conta: a sessão da memória
    // não vale mais, e o app pergunta à API quem está aqui antes de mostrar algo.
    if (leaving?.stored && !hasPendingLogout()) void queryClient.resetQueries({ queryKey: SESSION_QUERY_KEY, exact: true });
    clearPendingLogout();
    setLeaving(null);
  }

  useEffect(() => {
    if (!leaving) return;
    const { reopened, stored } = leaving;
    const controller = new AbortController();
    const { signal } = controller;
    let later = reopened;
    let running = false;
    let asked = false;

    async function finish() {
      // Um /auth/me que ainda estava a caminho não pode trazer a conta de volta.
      await queryClient.cancelQueries({ queryKey: SESSION_QUERY_KEY, exact: true });
      if (signal.aborted) return;
      queryClient.removeQueries({ queryKey: SESSION_ENDED_KEY, exact: true });
      queryClient.setQueryData(SESSION_LEFT_KEY, later ? 'later' : 'now');
      queryClient.setQueryData(SESSION_QUERY_KEY, null);
      forgetAccountData(queryClient);
      clearPendingLogout();
      setLeaving(null);
    }

    async function attempt() {
      if (running) return;
      running = true;
      // Outra aba já terminou a saída, desistiu dela ou entrou numa conta. Pedir para sair agora
      // derrubaria quem acabou de entrar: só confere a sessão.
      const stillLeaving = () => !stored || hasPendingLogout();
      const solvedElsewhere = !stillLeaving();
      let out: boolean;
      if (solvedElsewhere) {
        const session = await fetchSession({ signal }).catch(() => undefined);
        if (signal.aborted) return;
        if (session) {
          queryClient.setQueryData(SESSION_QUERY_KEY, session);
          setLeaving(null);
          return;
        }
        out = session === null;
      } else {
        out = await logout({ signal, stillLeaving });
      }
      if (signal.aborted) return;
      if (out) return finish();
      // A marca sumiu durante o pedido: confere já quem está na conta, sem esperar a próxima tentativa.
      if (!solvedElsewhere && !stillLeaving()) {
        running = false;
        return attempt();
      }

      later = true;
      setStuck(true);
      if (asked) setRetry('failed');
      asked = false;
      running = false;
    }

    tryNow.current = () => {
      asked = true;
      setRetry('trying');
      void attempt();
    };
    const tryIfVisible = () => {
      if (document.visibilityState === 'visible') void attempt();
    };
    const onOnline = () => void attempt();
    const interval = window.setInterval(tryIfVisible, RETRY_EVERY_MS);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', tryIfVisible);
    void attempt();

    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', tryIfVisible);
    };
  }, [leaving, queryClient]);

  return (
    <LogoutContext value={leave}>
      {leaving ? (
        <LogoutScreen stuck={stuck} retry={retry} onRetry={() => tryNow.current()} onBack={backToAccount} />
      ) : (
        children
      )}
    </LogoutContext>
  );
}
