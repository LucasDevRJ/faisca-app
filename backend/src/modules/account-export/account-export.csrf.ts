import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import { getAuthSession } from '../../middlewares/require-auth.js';

const COOKIE = 'faisca_export_csrf';

function expected(req: Request) {
  const { userId, sessionId, sessionVersion } = getAuthSession(req);
  return createHmac('sha256', env.JWT_SECRET)
    .update(JSON.stringify(['faisca-account-export-v1', userId, sessionId, sessionVersion])).digest('hex');
}

export const exportCsrfToken: RequestHandler = (req, res) => {
  const token = expected(req);
  res.cookie(COOKIE, token, {
    httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 30 * 60 * 1000,
  });
  res.json({ csrfToken: token });
};

export const requireExportCsrf: RequestHandler = (req, _res, next) => {
  const cookie: unknown = req.cookies[COOKIE];
  const header = req.get('X-CSRF-Token');
  if (typeof cookie !== 'string' || !/^[a-f0-9]{64}$/.test(cookie) || !header || !/^[a-f0-9]{64}$/.test(header)
    || !timingSafeEqual(Buffer.from(cookie, 'hex'), Buffer.from(header, 'hex'))
    || !timingSafeEqual(Buffer.from(cookie, 'hex'), Buffer.from(expected(req), 'hex'))) {
    throw new AppError(403, 'EXPORT_CSRF_INVALID', 'Atualize a página e tente novamente.');
  }
  next();
};
