import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { getAuthSession, type AuthSession } from '../../middlewares/require-auth.js';
import { passwordAttempt, type PasswordCheck } from '../auth/password-check.js';
import type { TwoFactorService } from '../two-factor/two-factor.service.js';
import type { ExportStores } from './account-export.files.js';
import { assertExportSession } from './account-export.data.js';
import { authorizeExportSchema, type ExportScope } from './account-export.schema.js';
import { prepareAccountExport, sameSecurityState, streamAccountExport } from './account-export.service.js';

const GRANT_COOKIE = 'faisca_export_grant';
const GRANT_TTL = 5 * 60 * 1000;
// O navegador fala com /api, mas o proxy remove esse prefixo antes de chegar ao Express.
const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/' };
type Grant = { hash: Buffer; expiresAt: number; session: AuthSession; scope: ExportScope; twoFactorEmail: boolean; totpEnabledAt: Date | null };
const digest = (token: string) => createHash('sha256').update(token).digest();
const key = (session: AuthSession) => `${session.userId}:${session.sessionId}`;
const emptyQuery = z.strictObject({});

function confirmationRequired() {
  return new AppError(403, 'EXPORT_CONFIRMATION_REQUIRED', 'Confirme sua identidade de novo para baixar a cópia.');
}

export function createAccountExportController(twoFactor: TwoFactorService, passwordCheck: PasswordCheck, stores: ExportStores) {
  // Uma instância da API, como os limites de autenticação. Nenhum conteúdo da cópia é armazenado
  // neste mapa, e um reinício simplesmente exige nova confirmação.
  const grants = new Map<string, Grant>();
  let exporting = false;

  const authorize: RequestHandler = async (req, res) => {
    emptyQuery.parse(req.query);
    const input = authorizeExportSchema.parse(req.body);
    const session = getAuthSession(req);
    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user || user.sessionVersion !== session.sessionVersion) throw confirmationRequired();
    await passwordCheck.confirm(passwordAttempt(req, input.password));
    await twoFactor.confirmSecondStep(user, input.via && input.otp ? { via: input.via, otp: input.otp } : undefined);
    const current = await assertExportSession(session);
    if (!sameSecurityState(current, user)) throw confirmationRequired();
    const now = Date.now();
    for (const [id, grant] of grants) if (grant.expiresAt <= now) grants.delete(id);
    const grantKey = key(session);
    if (grants.size >= 1000 && !grants.has(grantKey)) throw new AppError(503, 'EXPORT_BUSY', 'Muitas solicitações de cópia. Tente novamente em alguns minutos.');
    const token = randomBytes(32).toString('hex');
    grants.set(grantKey, { hash: digest(token), expiresAt: now + GRANT_TTL, session, scope: input.scope,
      twoFactorEmail: user.twoFactorEmail, totpEnabledAt: user.totpEnabledAt });
    res.cookie(GRANT_COOKIE, token, { ...cookieOptions, maxAge: GRANT_TTL });
    res.status(204).end();
  };

  const download: RequestHandler = async (req, res) => {
    emptyQuery.parse(req.query);
    if (req.method !== 'GET' || req.get('Sec-Fetch-Site') === 'cross-site') throw confirmationRequired();
    const session = getAuthSession(req);
    const grantKey = key(session);
    const grant = grants.get(grantKey);
    const token: unknown = req.cookies[GRANT_COOKIE];
    if (!grant || grant.expiresAt <= Date.now() || grant.session.sessionVersion !== session.sessionVersion
      || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !timingSafeEqual(grant.hash, digest(token))) throw confirmationRequired();
    if (exporting) throw new AppError(503, 'EXPORT_BUSY', 'Outra cópia está sendo gerada. Tente novamente daqui a pouco.');
    // Consumido antes da primeira consulta de dados, inclusive se houver duas requisições simultâneas.
    grants.delete(grantKey);
    res.clearCookie(GRANT_COOKIE, cookieOptions);
    exporting = true;
    try {
      const prepared = await prepareAccountExport(session, grant, grant.scope, stores);
      if (res.destroyed) return;
      await streamAccountExport(res, prepared);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      if (error instanceof AppError) throw error;
      // Erros de banco/armazenamento podem carregar chaves ou consultas. Não os encaminhe ao logger.
      throw new AppError(503, 'EXPORT_UNAVAILABLE', 'Não foi possível preparar a cópia. Tente novamente em alguns minutos.');
    } finally {
      exporting = false;
    }
  };
  return { authorize, download };
}
