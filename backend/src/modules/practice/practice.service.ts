import { AppError } from '../../errors/app-error.js';
import { prisma } from '../../lib/prisma.js';
import type { PracticeAccount } from './practice-invitation.js';
import { practiceNoticeFor, versionsCovering } from './practice-privacy.js';

type Professional = PracticeAccount & { id: string };

export async function hasPracticePrivacyAcceptance(account: Professional): Promise<boolean> {
  const acceptance = await prisma.practicePrivacyAcceptance.findFirst({
    where: { professionalId: account.id, version: { in: versionsCovering(practiceNoticeFor(account)) } },
    select: { acceptedAt: true },
  });
  return acceptance !== null;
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
