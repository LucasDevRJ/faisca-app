import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import { prisma } from '../lib/prisma.js';
import { getAuthUser } from './require-auth.js';

function forbidden() {
  return new AppError(403, 'FORBIDDEN', 'Você não tem acesso à área da equipe.');
}

export function isTeamSupportEmail(email: string): boolean {
  const allowed = env.TEAM_SUPPORT_EMAILS.split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

export function isTeamSupportAccount(account: {
  email: string;
  twoFactorEmail: boolean;
  totpEnabledAt: Date | null;
}): boolean {
  return isTeamSupportEmail(account.email) && (account.twoFactorEmail || account.totpEnabledAt !== null);
}

// Issue #183 / #400 / DEC-155: a lista TEAM_SUPPORT_EMAILS só concede acesso ao canal da equipe
// (mural da equipe e, na etapa seguinte, conversas de suporte). Exige 2FA ativo e nunca concede
// acesso a registros clínicos de pacientes (regra 1).
export const requireTeamSupport: RequestHandler = async (req, _res, next) => {
  const authUser = getAuthUser(req);
  if (!isTeamSupportEmail(authUser.email)) throw forbidden();

  const account = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { twoFactorEmail: true, totpEnabledAt: true },
  });
  if (!account || (!account.twoFactorEmail && account.totpEnabledAt === null)) throw forbidden();
  next();
};
