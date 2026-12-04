import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import { getAuthUser } from '../../middlewares/require-auth.js';

// Mesmo padrão do help-csrf.ts (DEC-145): token HMAC opaco vinculado à sessão e ao usuário,
// conferido em tempo constante entre o cookie httpOnly SameSite=Strict e o header X-CSRF-Token.
function expectedTextReviewCsrfToken(req: Request): string {
  return createHmac('sha256', env.JWT_SECRET)
    .update(JSON.stringify(['faisca-text-review-csrf-v1', getAuthUser(req).id, req.sessionId]))
    .digest('hex');
}

function isValidTextReviewCsrfToken(cookie: unknown, header: string | undefined, req: Request): boolean {
  if (
    typeof cookie !== 'string' ||
    !/^[a-f0-9]{64}$/.test(cookie) ||
    typeof header !== 'string' ||
    !/^[a-f0-9]{64}$/.test(header)
  ) {
    return false;
  }
  const actual = Buffer.from(cookie, 'hex');
  return (
    timingSafeEqual(actual, Buffer.from(header, 'hex')) &&
    timingSafeEqual(actual, Buffer.from(expectedTextReviewCsrfToken(req), 'hex'))
  );
}

export const textReviewCsrfToken: RequestHandler = (req, res) => {
  const csrfToken = expectedTextReviewCsrfToken(req);
  res.cookie('faisca_text_review_csrf', csrfToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 30 * 60 * 1000,
  });
  res.json({ csrfToken });
};

export const requireTextReviewCsrf: RequestHandler = (req, _res, next) => {
  if (!isValidTextReviewCsrfToken(req.cookies.faisca_text_review_csrf, req.get('X-CSRF-Token'), req)) {
    throw new AppError(403, 'TEXT_REVIEW_CSRF_INVALID', 'Atualize a página e confirme o envio novamente.');
  }
  next();
};
