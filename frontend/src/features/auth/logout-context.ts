import { createContext, useContext } from 'react';

// "Sair" da conta (DEC-198). Quem conduz a saída é o LogoutProvider, por cima de todas as telas.
export const LogoutContext = createContext<() => void>(() => undefined);

export function useLeaveAccount() {
  return useContext(LogoutContext);
}
