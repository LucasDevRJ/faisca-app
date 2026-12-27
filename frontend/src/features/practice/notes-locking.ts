import type { QueryClient } from '@tanstack/react-query';

// O pedido de trancar os registros de sessão que a API ainda não confirmou (DEC-200). Arquivo à parte porque a
// saída da conta (use-session.ts) também o usa.
const NOTES_KEY = 'practice-notes';
const LOCKING = 'locking';

// Fora da chave do Consultório: salvar uma ficha recarrega tudo de lá, e pedir registros trancados conta no
// alerta de acessos negados (DEC-141). Sai da memória com o resto da conta, no fim da sessão.
export const accessKey = (userId: string) => [NOTES_KEY, userId, 'access'] as const;
// Tudo o que tem texto de registro.
export const notesTextKey = (userId: string) => [NOTES_KEY, userId, 'text'] as const;
export const lockingKey = (userId: string) => [NOTES_KEY, userId, LOCKING] as const;
export const isLockingKey = (key: readonly unknown[]) => key[0] === NOTES_KEY && key[2] === LOCKING;

export type Locking = {
  // Muda a cada Trancar e a cada abertura: uma resposta de uma rodada anterior não vale mais.
  round: number;
  pending: boolean;
  failed: boolean;
  // A API disse que estão abertos, e ninguém trancou depois.
  opened: boolean;
};
export const NOT_LOCKING: Locking = { round: 0, pending: false, failed: false, opened: false };

export const lockingOf = (client: QueryClient, userId: string) => client.getQueryData<Locking>(lockingKey(userId)) ?? NOT_LOCKING;

export function setLocking(client: QueryClient, userId: string, change: Partial<Locking>) {
  client.setQueryData<Locking>(lockingKey(userId), { ...lockingOf(client, userId), ...change });
}

// Sair também tranca (DEC-196). A API fecha tudo ao encerrar a sessão; isto vale para quando ela não
// respondeu e a conta volta sem a senha (DEC-198).
export function lockOnLeave(client: QueryClient) {
  for (const { queryKey } of client.getQueryCache().findAll({ predicate: (query) => isLockingKey(query.queryKey) })) {
    const userId = queryKey[1] as string;
    const { opened, round } = lockingOf(client, userId);
    if (opened) setLocking(client, userId, { round: round + 1, pending: true, failed: false, opened: false });
  }
}
