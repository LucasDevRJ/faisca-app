import { env } from '../../config/env.js';
import type { User } from '../../generated/prisma/client.js';

export function isPracticeInvited(account: Pick<User, 'email' | 'hasTherapistProfile' | 'professionalKind'>) {
  return account.hasTherapistProfile
    && (account.professionalKind === 'PSICOLOGIA' || account.professionalKind === 'PSIQUIATRIA')
    && env.PRACTICE_ACCESS_EMAILS.split(',').some((email) => email.trim().toLowerCase() === account.email.trim().toLowerCase());
}
