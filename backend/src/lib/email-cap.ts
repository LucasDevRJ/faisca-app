const MAX_EMAILS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

// Teto de avisos por e-mail (DEC-091, DEC-204): 5 por conta a cada 24 h, para repetir a mesma ação não gastar a
// cota do Resend. Cada chamada cria um contador próprio. Em memória, como os limites de tentativa (DEC-025).
export function createEmailCap() {
  const sent = new Map<string, number[]>();

  // Responde se ainda cabe um aviso e, se couber, já o conta.
  return (userId: string, now: number): boolean => {
    const recent = (sent.get(userId) ?? []).filter((at) => now - at < DAY_MS);
    const allowed = recent.length < MAX_EMAILS;
    if (allowed) recent.push(now);
    sent.set(userId, recent);
    return allowed;
  };
}
