import { AppError } from '../../errors/app-error.js';
import type { User } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import type { AuthSession } from '../../middlewares/require-auth.js';
import { assertPracticeTwoFactor, hasPracticeNotes, type PracticeAccount } from './practice-invitation.js';
import { assertNotesUnlocked } from './practice-notes-access.service.js';
import { ensureNoteKeys } from './practice-notes-keys.js';
import { countPatientsWithNotes } from './practice-patients.service.js';
import { hasNotesPrivacyAcceptance, hasPracticePrivacyAcceptance, practicePrivacyRequired } from './practice.service.js';

type Reader = PracticeAccount & Pick<User, 'id' | 'twoFactorEmail' | 'totpEnabledAt'>;

// Quem lê e baixa registros de sessão (DEC-201): a psicóloga com a área aberta ou quem já escreveu algum. A
// segunda fica só com a leitura do que é dela: guardar o prontuário continua sendo dever dela, mesmo sem o
// convite. Toda rota que grava segue atrás da guarda do Consultório. Sem a chave certa, a área inteira para.
export async function assertNotesReader(account: Reader): Promise<void> {
  const isOpen = hasPracticeNotes(account);
  if (!isOpen && await countPatientsWithNotes(account.id) === 0) {
    throw new AppError(403, 'FORBIDDEN', 'Você não tem acesso aos registros de sessão.');
  }
  assertPracticeTwoFactor(account);
  if (!await (isOpen ? hasPracticePrivacyAcceptance(account) : hasNotesPrivacyAcceptance(account.id))) {
    throw practicePrivacyRequired();
  }
  await ensureNoteKeys();
}

// Montar o PDF leva alguns segundos. Se a sessão, o acesso ou a senha deste aparelho deixou de valer nesse
// meio-tempo, o arquivo é descartado.
export async function assertStillReader(session: AuthSession, notesToken: string | null): Promise<void> {
  const account = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true, email: true, hasTherapistProfile: true, professionalKind: true, twoFactorEmail: true, totpEnabledAt: true,
      emailConfirmedAt: true, sessionVersion: true,
    },
  });
  if (!account?.emailConfirmedAt || account.sessionVersion !== session.sessionVersion) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.');
  }
  await assertNotesReader(account);
  await assertNotesUnlocked(session, notesToken);
}
