import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import type { User } from '../../generated/prisma/client.js';

export type PracticeAccount = Pick<User, 'email' | 'hasTherapistProfile' | 'professionalKind'>;

function isListed(emails: string, account: PracticeAccount) {
  return emails.split(',').some((email) => email.trim().toLowerCase() === account.email.trim().toLowerCase());
}

export function isPracticeInvited(account: PracticeAccount) {
  return account.hasTherapistProfile
    && (account.professionalKind === 'PSICOLOGIA' || account.professionalKind === 'PSIQUIATRIA')
    && isListed(env.PRACTICE_ACCESS_EMAILS, account);
}

// Registros de sessão (DEC-193): só psicólogas convidadas ao Consultório e com a área aberta para elas.
export function hasPracticeNotes(account: PracticeAccount) {
  return account.professionalKind === 'PSICOLOGIA' && isPracticeInvited(account) && isListed(env.PRACTICE_NOTES_EMAILS, account);
}

export function assertPracticeTwoFactor({ twoFactorEmail, totpEnabledAt }: Pick<User, 'twoFactorEmail' | 'totpEnabledAt'>) {
  if (!twoFactorEmail && totpEnabledAt === null) {
    throw new AppError(403, 'PRACTICE_TWO_FACTOR_REQUIRED', 'Ative a verificação em duas etapas em Conta para usar o Consultório.');
  }
}
