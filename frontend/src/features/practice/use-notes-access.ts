import { useCallback, useEffect, useRef, useState } from 'react';
import { skipToken, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getApiError } from '../auth/auth-api';
import { accessKey, lockingKey, lockingOf, NOT_LOCKING, notesTextKey, setLocking } from './notes-locking';
import { fetchNotesAccess, lockNotes, renewNotesAccess, unlockNotes, type PracticeNotesAccess } from './practice-notes-api';
import { isPassingFailure } from './use-practice';

// A senha de novo antes dos registros de sessão (DEC-196, DEC-200). Quem barra é a API; aqui a tela cobre o
// texto e o tira da memória quando o tempo acaba, quando ela tranca ou quando a API diz que fechou.

const CLOSED: PracticeNotesAccess = { unlocked: false, expiresInSeconds: 0 };
// O aviso de uso divide o limite de gravações com os rascunhos: no máximo um por minuto.
const RENEW_EVERY_MS = 60_000;
// Um intervalo, e não um relógio só: ao acordar o computador, o tempo que passou dormindo também conta.
const CHECK_EVERY_MS = 5_000;
const RETRY_LOCK_MS = 30_000;
const ACTIVITY = ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove'] as const;
const CHANNEL = 'faisca:notes-locked';
// Uma senha recusada: o erro é do campo quando ela não confere, e um aviso à parte no resto.
export type PasswordProblem = { field: boolean; message: string };
// Tocar em Trancar não é usar os registros: não pode renovar o tempo deles.
export const LOCK_BUTTON = { 'data-locks-notes': true } as const;

// Uma consulta que já estava a caminho traria a situação de antes.
async function setAccess(client: QueryClient, userId: string, access: PracticeNotesAccess) {
  const { round } = lockingOf(client, userId);
  await client.cancelQueries({ queryKey: accessKey(userId) });
  if (lockingOf(client, userId).round === round) client.setQueryData(accessKey(userId), access);
}

function requestLock(client: QueryClient, userId: string) {
  setLocking(client, userId, { round: lockingOf(client, userId).round + 1, pending: true, failed: false, opened: false });
  void setAccess(client, userId, CLOSED);
}

// Trancar e abrir vão em fila, para a API recebê-los na ordem em que ela pediu. Sem internet, falham na hora.
const accessMutation = (userId: string, action: 'unlock' | 'renew' | 'lock') => ({
  mutationKey: [...accessKey(userId), action],
  networkMode: 'always',
  ...(action !== 'renew' && { scope: { id: accessKey(userId).join(':') } }),
} as const);

function useLocking(userId: string) {
  return useQuery({
    queryKey: lockingKey(userId), queryFn: skipToken, initialData: NOT_LOCKING, staleTime: Infinity, gcTime: Infinity,
  }).data ?? NOT_LOCKING;
}

export function useUnlockNotes(userId: string) {
  const client = useQueryClient();
  return useMutation({
    ...accessMutation(userId, 'unlock'),
    mutationFn: unlockNotes,
    // A senha não fica guardada na memória do app.
    gcTime: 0,
    onMutate: () => lockingOf(client, userId).round,
    onSuccess: (access, _password, round) => {
      // Ela trancou enquanto a senha estava a caminho: vale o Trancar, que é mandado de novo.
      if (lockingOf(client, userId).round !== round) return requestLock(client, userId);
      setLocking(client, userId, { round: round + 1, pending: false, failed: false, opened: true });
      return setAccess(client, userId, access);
    },
    onError: (_error, _password, round) => {
      const current = lockingOf(client, userId);
      if (current.pending && current.round !== round) requestLock(client, userId);
    },
  });
}

// Fica na moldura do app: Trancar insiste até a API confirmar, mesmo que ela vá para outra tela, porque sem
// a resposta os registros continuariam abertos no servidor.
export function PracticeNotesLocker({ userId }: { userId: string }) {
  const client = useQueryClient();
  const { pending, round } = useLocking(userId);
  const { mutate } = useMutation({
    ...accessMutation(userId, 'lock'),
    mutationFn: async () => {
      try {
        await lockNotes();
      } catch (error) {
        // Uma recusa também fecha neste aparelho: a API tira o cookie dos registros antes de conferir o resto.
        // Insistir nela só geraria alerta de acessos negados (DEC-141).
        if (isPassingFailure(error)) throw error;
      }
    },
    onError: () => setLocking(client, userId, { failed: true }),
    onSuccess: async () => {
      await setAccess(client, userId, CLOSED);
      setLocking(client, userId, { pending: false, failed: false });
      if (typeof BroadcastChannel === 'undefined') return;
      const channel = new BroadcastChannel(CHANNEL);
      channel.postMessage(null);
      channel.close();
    },
  });
  useEffect(() => {
    if (!pending) return;
    const waiting = (action: 'lock' | 'unlock') => client.isMutating({ mutationKey: [...accessKey(userId), action] }) > 0;
    // Com a senha a caminho, trancar fecharia o que ela está abrindo.
    const send = () => { if (!waiting('lock') && !waiting('unlock')) mutate(); };
    const whenVisible = () => { if (document.visibilityState === 'visible') send(); };
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    send();
    const timer = setInterval(whenVisible, RETRY_LOCK_MS);
    window.addEventListener('online', send);
    window.addEventListener('beforeunload', warn);
    document.addEventListener('visibilitychange', whenVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', send);
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('visibilitychange', whenVisible);
    };
  }, [pending, round, mutate, client, userId]);
  return null;
}

export function useNotesAccess(userId: string) {
  const client = useQueryClient();
  const locking = useLocking(userId);
  const access = useQuery({
    queryKey: accessKey(userId),
    queryFn: async ({ signal }) => {
      try {
        const state = await fetchNotesAccess(signal);
        if (!signal.aborted) setLocking(client, userId, { opened: state.unlocked });
        return state;
      } catch (error) {
        // Uma recusa fecha e continua fechada, mesmo que a próxima conferência só falhe por falta de rede.
        if (!signal.aborted && !isPassingFailure(error)) client.setQueryData(accessKey(userId), CLOSED);
        throw error;
      }
    },
    enabled: !locking.pending,
    retry: false,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  // Numa falha passageira, os registros abertos continuam na tela até o tempo acabar.
  const open = !locking.pending && !!access.data?.unlocked;
  const { dataUpdatedAt } = access;
  const lifetime = (access.data?.expiresInSeconds ?? 0) * 1000;

  // Um aviso de uso que saiu antes de a tela fechar não a reabre. Não muda a rodada, que é só do Trancar e da senha.
  const closings = useRef(0);
  const cover = useCallback(() => {
    closings.current += 1;
    return setAccess(client, userId, CLOSED);
  }, [client, userId]);
  const recheck = useCallback(() => client.invalidateQueries({ queryKey: accessKey(userId) }), [client, userId]);

  const { mutate: renew } = useMutation({
    ...accessMutation(userId, 'renew'),
    mutationFn: renewNotesAccess,
    onMutate: () => ({ round: lockingOf(client, userId).round, closing: closings.current }),
    onSuccess: (state, _input, { round, closing }) => {
      if (lockingOf(client, userId).round === round && closings.current === closing) return setAccess(client, userId, state);
    },
    onError: (error) => { if (!isPassingFailure(error)) void recheck(); },
  });

  // A senha recusada no PDF que fechou os registros neste aparelho (DEC-209). Some quando eles abrem de novo.
  const [refusal, setRefusal] = useState<PasswordProblem | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setRefusal(null);
  }

  // O texto sai da memória assim que os registros fecham.
  useEffect(() => {
    if (!open) client.removeQueries({ queryKey: notesTextKey(userId) });
  }, [open, client, userId]);

  useEffect(() => {
    if (!open) return;
    const start = performance.now();
    // Dois relógios: o do aparelho conta o tempo dormindo, e o outro não muda se alguém acertar a hora.
    const expired = () => Date.now() >= dataUpdatedAt + lifetime || performance.now() - start >= lifetime;
    const check = () => { if (expired()) void cover(); };
    const used = (event: Event) => {
      if (expired()) return void cover();
      if (event.target instanceof Element && event.target.closest('[data-locks-notes]')) return;
      const last = client.getMutationCache().findAll({ mutationKey: [...accessKey(userId), 'renew'] }).at(-1)?.state.submittedAt ?? 0;
      if (Math.abs(Date.now() - last) >= RENEW_EVERY_MS) renew();
    };
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    for (const type of ACTIVITY) document.addEventListener(type, used, { capture: true, passive: true });
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      for (const type of ACTIVITY) document.removeEventListener(type, used, { capture: true });
    };
  }, [open, dataUpdatedAt, lifetime, cover, renew, client, userId]);

  // Trancado em outra janela deste navegador.
  useEffect(() => {
    if (!open || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => { void cover(); };
    return () => channel.close();
  }, [open, cover]);

  return {
    open,
    checking: !locking.pending && access.isPending,
    // Já se sabe que está fechado e a conferência só tropeçou: vale o pedido da senha.
    error: !locking.pending && access.isError && !open && !(access.data && isPassingFailure(access.error)) ? access.error : null,
    retry: () => { void access.refetch(); },
    lock: () => requestLock(client, userId),
    locking: locking.pending,
    lockFailed: locking.pending && locking.failed,
    refusal,
    // Para toda chamada que lê ou grava registro: se a API disser que fechou, a tela cobre. Outra recusa pode
    // ser a área que fechou para a conta, e a conferência diz. Quando a senha do PDF é recusada, o erro espera a
    // conferência: se foi ela que fechou os registros, a janela some com eles, e o motivo vai para o formulário.
    guarded: useCallback(async <T,>(request: Promise<T>): Promise<T> => {
      try {
        return await request;
      } catch (error) {
        const { code, status, message } = getApiError(error);
        const wrongPassword = code === 'INVALID_PASSWORD';
        if (code === 'PRACTICE_NOTES_LOCKED') void cover();
        else if (status === 403) void recheck();
        else if (wrongPassword || status === 429) {
          setRefusal({ field: wrongPassword, message });
          await recheck();
          if (client.getQueryData<PracticeNotesAccess>(accessKey(userId))?.unlocked) setRefusal(null);
        }
        throw error;
      }
    }, [cover, recheck, client, userId]),
  };
}

export type NotesAccess = ReturnType<typeof useNotesAccess>;

// O título, que recebe o foco, e o recado de uma área de registros que abre e fecha.
export function useNotesArea(access: NotesAccess) {
  const { open, locking, lockFailed, error } = access;
  const [feedback, setFeedback] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    // Sem mandar digitar a senha: com o aparelho barrado (DEC-209), ela também é recusada.
    setFeedback(open ? '' : locking ? 'Registros trancados.' : 'Os registros fecharam.');
  }

  // O que tinha o foco sumiu ao abrir ou fechar: ele vai para o título, e não para o começo da página.
  const focusedFor = useRef(open);
  useEffect(() => {
    if (focusedFor.current === open) return;
    focusedFor.current = open;
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [open]);

  // "Registros trancados." só depois de a API confirmar.
  const status = locking ? (lockFailed ? '' : 'Trancando…') : error ? '' : feedback;
  return { heading, setFeedback, status };
}
