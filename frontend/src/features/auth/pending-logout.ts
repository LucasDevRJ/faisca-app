// Saída pendente (DEC-198): a pessoa tocou em Sair e o app ainda não conseguiu encerrar a sessão. A
// marca fica no aparelho para a saída terminar mesmo que o app seja fechado. Guarda só que há uma
// saída por terminar: sem nome, conta, token ou registro.
export const PENDING_LOGOUT_STORAGE_KEY = 'faisca:pending-logout';

// Devolve false quando o navegador não deixa guardar: a saída continua valendo com o app aberto.
export function markPendingLogout(): boolean {
  try {
    localStorage.setItem(PENDING_LOGOUT_STORAGE_KEY, 'true');
    return true;
  } catch {
    return false;
  }
}

export function hasPendingLogout(): boolean {
  try {
    return localStorage.getItem(PENDING_LOGOUT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

// Ao terminar de sair, ao voltar para a conta e em todo login: uma marca antiga nunca pode tirar da
// conta quem acabou de entrar.
export function clearPendingLogout() {
  try {
    localStorage.removeItem(PENDING_LOGOUT_STORAGE_KEY);
  } catch {
    // Sem localStorage não há marca para apagar.
  }
}
