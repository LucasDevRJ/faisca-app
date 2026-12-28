import { AppError } from '../../errors/app-error.js';
import { verifyPassword } from '../../lib/password.js';
import { prisma } from '../../lib/prisma.js';
import { generateToken, hashToken } from '../../lib/secure-token.js';
import type { AuthSession } from '../../middlewares/require-auth.js';

// A senha de novo antes dos registros de sessão (DEC-196). Cada aparelho abre o seu: vale para a sessão que
// digitou a senha, com o cookie que ela recebeu, até 30 minutos sem uso ou 12 horas depois da senha.
const IDLE_MS = 30 * 60_000;
export const NOTES_ACCESS_MS = 12 * 60 * 60_000;

function openHere({ userId, sessionId, sessionVersion }: AuthSession, token: string, now: number) {
  return {
    userId,
    sessionId,
    sessionVersion,
    tokenHash: hashToken(token),
    lastUsedAt: { gt: new Date(now - IDLE_MS) },
    confirmedAt: { gt: new Date(now - NOTES_ACCESS_MS) },
  };
}

// Para abrir os registros e, de novo, a cada PDF (DEC-201).
export async function assertAccountPassword(userId: string, password: string): Promise<void> {
  const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
  if (!(await verifyPassword(password, passwordHash))) {
    throw new AppError(400, 'INVALID_PASSWORD', 'A senha não confere.');
  }
}

// Confere a senha e devolve o token do cookie. O banco fica só com o hash dele.
export async function unlockNotes({ userId, sessionId, sessionVersion }: AuthSession, password: string): Promise<string> {
  await assertAccountPassword(userId, password);
  const now = new Date();
  const token = generateToken();
  const access = { tokenHash: hashToken(token), sessionVersion, confirmedAt: now, lastUsedAt: now };
  await prisma.practiceNotesAccess.upsert({
    where: { userId_sessionId: { userId, sessionId } },
    create: { userId, sessionId, ...access },
    update: access,
  });
  return token;
}

// Só olha, sem contar como uso. O tempo vai em segundos porque o relógio do aparelho pode estar errado.
export async function notesAccessState(session: AuthSession, token: string | null) {
  const now = Date.now();
  const access = token === null ? null : await prisma.practiceNotesAccess.findFirst({
    where: openHere(session, token, now),
    select: { confirmedAt: true, lastUsedAt: true },
  });
  if (!access) return { unlocked: false, expiresInSeconds: 0 };
  const expiresAt = Math.min(access.lastUsedAt.getTime() + IDLE_MS, access.confirmedAt.getTime() + NOTES_ACCESS_MS);
  return { unlocked: true, expiresInSeconds: Math.floor((expiresAt - now) / 1000) };
}

export async function assertNotesUnlocked(session: AuthSession, token: string | null): Promise<void> {
  if (!(await notesAccessState(session, token)).unlocked) {
    throw new AppError(403, 'PRACTICE_NOTES_LOCKED', 'Digite a senha da sua conta para abrir os registros de sessão.');
  }
}

// Adia o fechamento por falta de uso. Só muda o que ainda está aberto, num passo só, para não reabrir o que
// acabou de ser trancado.
export async function renewNotesAccess(session: AuthSession, token: string | null): Promise<void> {
  if (token === null) return;
  const now = Date.now();
  await prisma.practiceNotesAccess.updateMany({
    where: openHere(session, token, now),
    data: { lastUsedAt: new Date(now) },
  });
}

export async function lockNotes({ userId, sessionId }: AuthSession): Promise<void> {
  await prisma.practiceNotesAccess.deleteMany({ where: { userId, sessionId } });
}

// Depois que os registros fecham, os horários não ficam guardados: a limpeza diária os apaga.
export async function pruneNotesAccess(now = Date.now()): Promise<number> {
  const { count } = await prisma.practiceNotesAccess.deleteMany({
    where: {
      OR: [{ lastUsedAt: { lte: new Date(now - IDLE_MS) } }, { confirmedAt: { lte: new Date(now - NOTES_ACCESS_MS) } }],
    },
  });
  return count;
}
