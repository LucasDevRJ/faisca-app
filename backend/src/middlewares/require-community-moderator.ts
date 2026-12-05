import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';
import { env } from '../config/env.js';
import { getAuthUser, type AuthUser } from './require-auth.js';

function forbidden() {
  return new AppError(403, 'FORBIDDEN', 'Você não tem acesso à moderação da comunidade.');
}

export function isCommunityModeratorAccount(account: Pick<AuthUser, 'email' | 'twoFactorEmail' | 'totpEnabledAt'>): boolean {
  const allowed = env.COMMUNITY_MODERATOR_EMAILS.split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(account.email.toLowerCase()) && (account.twoFactorEmail || account.totpEnabledAt !== null);
}

// O requireAuth carrega o e-mail e o estado atual do 2FA do banco a cada requisição.
export const requireCommunityModerator: RequestHandler = (req, _res, next) => {
  if (!isCommunityModeratorAccount(getAuthUser(req))) throw forbidden();
  next();
};
