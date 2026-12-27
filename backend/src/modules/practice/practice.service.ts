import { AppError } from '../../errors/app-error.js';
import { prisma } from '../../lib/prisma.js';
import type { PracticeAccount } from './practice-invitation.js';
import { NOTES_VERSIONS, practiceNoticeFor, versionsCovering } from './practice-privacy.js';

type Professional = PracticeAccount & { id: string };

export const practicePrivacyRequired = () =>
  new AppError(403, 'PRACTICE_PRIVACY_REQUIRED', 'Leia e aceite o aviso de privacidade do Consultório para continuar.');

async function hasAccepted(professionalId: string, versions: readonly string[]): Promise<boolean> {
  const acceptance = await prisma.practicePrivacyAcceptance.findFirst({
    where: { professionalId, version: { in: [...versions] } },
    select: { acceptedAt: true },
  });
  return acceptance !== null;
}

export function hasPracticePrivacyAcceptance(account: Professional): Promise<boolean> {
  return hasAccepted(account.id, versionsCovering(practiceNoticeFor(account)));
}

// Para reler o que já escreveu, sem a área aberta (DEC-201): vale qualquer versão que trate dos registros.
export function hasNotesPrivacyAcceptance(professionalId: string): Promise<boolean> {
  return hasAccepted(professionalId, NOTES_VERSIONS);
}

export async function acceptPracticePrivacy(account: Professional, version: string): Promise<void> {
  if (version !== practiceNoticeFor(account).version) {
    throw new AppError(409, 'PRACTICE_NOTICE_CHANGED', 'O aviso do Consultório mudou. Leia a versão atual para continuar.');
  }

  // Repetir o aceite preserva a primeira data, mesmo com duas requisições simultâneas.
  await prisma.practicePrivacyAcceptance.createMany({
    data: { professionalId: account.id, version },
    skipDuplicates: true,
  });
}
