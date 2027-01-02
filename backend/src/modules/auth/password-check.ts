import type { Request, RequestHandler } from 'express';
import { AppError } from '../../errors/app-error.js';
import type { User } from '../../generated/prisma/client.js';
import type { RunAfterResponse } from '../../lib/background.js';
import { describeDevice } from '../../lib/device.js';
import { createEmailCap } from '../../lib/email-cap.js';
import { logger } from '../../lib/logger.js';
import type { Mailer } from '../../lib/mailer.js';
import { verifyPassword } from '../../lib/password.js';
import { prisma } from '../../lib/prisma.js';
import { pushToDevices } from '../../lib/push-devices.js';
import type { PushSender } from '../../lib/web-push.js';
import { createPasswordCheckLimits, tooManyRequests } from '../../middlewares/rate-limit.js';
import { getAuthSession, type AuthSession } from '../../middlewares/require-auth.js';
import { passwordLockedEmail, passwordPausedEmail, wrongPasswordPushMessage } from './auth.emails.js';

// A senha pedida com a conta aberta (DEC-209): excluir a conta, sair de todos os aparelhos, trocar a senha, 2FA,
// baixar os dados e os registros de sessão do Consultório. Os erros seguidos de cada aparelho ficam no banco, para
// esperar ou um deploy não zerarem a conta. No 10º, aquele aparelho espera 15 minutos. No 20º, só volta a aceitar a
// senha depois de sair da conta e entrar de novo. Nos dois, a pessoa é avisada.
const PAUSE_AT = 10;
const LOCK_AT = 20;
const PAUSE_MS = 15 * 60_000;
const KEEP_MS = 30 * 24 * 60 * 60_000;

// 429, e não 403: o 403 contaria no alerta de quem tenta ver dado de outra pessoa (DEC-141).
const deviceLocked = () => new AppError(
  429,
  'PASSWORD_LOCKED',
  'Foram muitas senhas erradas neste aparelho. Para tentar de novo, saia da conta e entre outra vez. Se não lembra a senha, toque em "Esqueci minha senha" na tela de entrada.',
);

// Uma senha digitada e o aparelho de onde ela veio.
export type PasswordAttempt = { session: AuthSession; password: string; device: string | null };

export function passwordAttempt(req: Request, password: string): PasswordAttempt {
  return { session: getAuthSession(req), password, device: describeDevice(req.get('user-agent')) };
}

async function assertNotBlocked({ userId, sessionId }: AuthSession, now: Date): Promise<void> {
  const row = await prisma.passwordFailure.findUnique({ where: { userId_sessionId: { userId, sessionId } } });
  if (!row) return;
  if (row.failures >= LOCK_AT) throw deviceLocked();
  if (row.failures === PAUSE_AT && row.lastFailedAt.getTime() > now.getTime() - PAUSE_MS) throw tooManyRequests();
}

// Conta a tentativa antes de conferir a senha, num comando só: pedidos juntos não passam do limite. A mesma regra
// do assertNotBlocked. Sem linha de volta, o aparelho já estava barrado, e a senha nem é conferida.
async function countAttempt(session: AuthSession, now: Date): Promise<number> {
  const [row] = await prisma.$queryRaw<{ failures: number }[]>`
    INSERT INTO "PasswordFailure" ("userId", "sessionId", "failures", "lastFailedAt")
    VALUES (${session.userId}::uuid, ${session.sessionId}, 1, ${now})
    ON CONFLICT ("userId", "sessionId") DO UPDATE
      SET "failures" = "PasswordFailure"."failures" + 1, "lastFailedAt" = EXCLUDED."lastFailedAt"
      WHERE "PasswordFailure"."failures" < ${LOCK_AT}
        AND NOT ("PasswordFailure"."failures" = ${PAUSE_AT}
          AND "PasswordFailure"."lastFailedAt" > ${new Date(now.getTime() - PAUSE_MS)})
    RETURNING "failures"
  `;
  if (row) return row.failures;
  await assertNotBlocked(session, now);
  // A senha certa de outro pedido zerou a conta neste meio-tempo.
  throw tooManyRequests();
}

export function createPasswordCheck({ mailer, pushSender, runAfterResponse }: {
  mailer: Mailer;
  pushSender?: PushSender;
  runAfterResponse: RunAfterResponse;
}) {
  const takeEmailSlot = createEmailCap();

  async function warn({ id, email, name }: User, { session: { sessionId }, device }: PasswordAttempt, failures: number, now: Date) {
    logger.warn({ userId: id, failures }, 'Senha errada várias vezes com a conta aberta');
    if (takeEmailSlot(id, now.getTime())) {
      const message = failures === PAUSE_AT ? passwordPausedEmail : passwordLockedEmail;
      await runAfterResponse('wrong-password-email', () => mailer.send(message(email, name, now, device)));
    }
    await runAfterResponse('wrong-password-push', () => pushToDevices(pushSender, id, wrongPasswordPushMessage(), sessionId));
    // Antes da resposta: quem está com aquele aparelho deixa de ler os registros de sessão (DEC-196). Por último, para
    // uma falha aqui não impedir o aviso.
    await prisma.practiceNotesAccess.deleteMany({ where: { userId: id, sessionId } });
  }

  // Devolve a conta quando a senha confere, e os erros daquele aparelho somem.
  async function confirm(attempt: PasswordAttempt, wrongMessage = 'A senha não confere.'): Promise<User> {
    const { session, password } = attempt;
    const now = new Date();
    const failures = await countAttempt(session, now);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
    if (await verifyPassword(password, user.passwordHash)) {
      await prisma.passwordFailure.deleteMany({ where: { userId: session.userId, sessionId: session.sessionId } });
      return user;
    }
    if (failures === PAUSE_AT || failures === LOCK_AT) await warn(user, attempt, failures, now);
    throw failures === LOCK_AT ? deviceLocked() : new AppError(400, 'INVALID_PASSWORD', wrongMessage);
  }

  // Vem antes dos contadores em memória: insistir num aparelho barrado não gasta as tentativas dos outros.
  const refuseBlocked: RequestHandler = async (req, _res, next) => {
    await assertNotBlocked(getAuthSession(req), new Date());
    next();
  };

  return { limits: [refuseBlocked, ...createPasswordCheckLimits()], confirm };
}

export type PasswordCheck = ReturnType<typeof createPasswordCheck>;

// Para a limpeza diária. Sair da conta não apaga: o cookie copiado antes continuaria valendo, com a conta zerada.
export async function prunePasswordFailures(now = Date.now()): Promise<number> {
  const { count } = await prisma.passwordFailure.deleteMany({ where: { lastFailedAt: { lte: new Date(now - KEEP_MS) } } });
  return count;
}
