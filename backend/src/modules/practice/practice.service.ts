import { AppError } from '../../errors/app-error.js';
import { prisma } from '../../lib/prisma.js';
import { practicePrivacyNotice } from './practice-privacy.js';

export async function hasPracticePrivacyAcceptance(professionalId: string): Promise<boolean> {
  const acceptance = await prisma.practicePrivacyAcceptance.findUnique({
    where: { professionalId_version: { professionalId, version: practicePrivacyNotice.version } },
    select: { acceptedAt: true },
  });
  return acceptance !== null;
}

export async function acceptPracticePrivacy(professionalId: string, version: string): Promise<void> {
  if (version !== practicePrivacyNotice.version) {
    throw new AppError(409, 'PRACTICE_NOTICE_CHANGED', 'O aviso do Consultório mudou. Leia a versão atual para continuar.');
  }

  // Repetir o aceite preserva a primeira data, mesmo com duas requisições simultâneas.
  await prisma.practicePrivacyAcceptance.createMany({
    data: { professionalId, version },
    skipDuplicates: true,
  });
}
