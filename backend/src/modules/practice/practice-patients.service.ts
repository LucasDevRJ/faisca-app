import { AppError } from '../../errors/app-error.js';
import { Prisma } from '../../generated/prisma/client.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { lockTransaction } from '../../lib/transaction-lock.js';
import type { PracticePatientInput, PracticePatientUpdate } from './practice-patients.schema.js';

const linkStatusSelect = {
  therapistId: true,
  revokedAt: true,
} satisfies Prisma.TherapistLinkSelect;

function linkStatus(link: { therapistId: string; revokedAt: Date | null } | null, professionalId: string) {
  if (!link) return 'UNLINKED';
  return link.therapistId === professionalId && !link.revokedAt ? 'ACTIVE' : 'ENDED';
}

function unavailable() {
  return new AppError(403, 'FORBIDDEN', 'Você não tem acesso a esta ficha.');
}

function unavailableLink() {
  return new AppError(403, 'PRACTICE_LINK_UNAVAILABLE', 'Escolha um vínculo ativo da sua conta.');
}

function writeFailed(error: unknown): never {
  if (error instanceof AppError) throw error;
  // O erro do driver pode incluir valores da ficha na mensagem ou na pilha.
  logger.error({ code: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : 'UNKNOWN' }, 'Falha ao gravar ficha no Consultório');
  throw new AppError(500, 'INTERNAL_ERROR', 'Não foi possível salvar a ficha.');
}

function activePatient(professionalId: string, id: string) {
  return { professionalId, id, archivedAt: null };
}

export async function listPracticePatients(professionalId: string) {
  const patients = await prisma.practicePatient.findMany({
    where: { professionalId, archivedAt: null },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, link: { select: linkStatusSelect } },
  });
  return patients.map(({ id, name, link }) => ({ id, name, linkStatus: linkStatus(link, professionalId) }));
}

export async function getPracticePatient(professionalId: string, id: string) {
  const patient = await prisma.practicePatient.findFirst({
    where: activePatient(professionalId, id),
    select: {
      id: true, name: true, contact: true, observation: true, sessionFeeCents: true,
      link: { select: { ...linkStatusSelect, patientId: true } },
    },
  });
  if (!patient) throw unavailable();
  const { link, ...fields } = patient;
  const status = linkStatus(link, professionalId);
  // O identificador serve para abrir a leitura existente. Aquela API confere o vínculo,
  // as áreas compartilhadas e os aceites aplicáveis em cada consulta.
  return { ...fields, linkStatus: status, linkedPatientId: status === 'ACTIVE' && link ? link.patientId : null };
}

export async function createPracticePatient(professionalId: string, input: PracticePatientInput) {
  try {
    return await prisma.practicePatient.create({ data: { ...input, professionalId }, select: { id: true } });
  } catch (error) {
    writeFailed(error);
  }
}

export async function updatePracticePatient(professionalId: string, id: string, input: PracticePatientUpdate) {
  try {
    const result = await prisma.practicePatient.updateMany({ where: activePatient(professionalId, id), data: input });
    if (result.count === 0) throw unavailable();
  } catch (error) {
    writeFailed(error);
  }
}

export async function archivePracticePatient(professionalId: string, id: string) {
  const result = await prisma.practicePatient.updateMany({
    where: activePatient(professionalId, id),
    data: { archivedAt: new Date() },
  });
  // A repetição da operação para a mesma ficha preserva a data de arquivamento.
  if (result.count === 0 && !await prisma.practicePatient.findFirst({ where: { professionalId, id }, select: { id: true } })) {
    throw unavailable();
  }
}

export async function listPracticeLinks(professionalId: string) {
  const links = await prisma.therapistLink.findMany({
    where: { therapistId: professionalId, revokedAt: null },
    orderBy: [{ patient: { name: 'asc' } }, { id: 'asc' }],
    select: { id: true, patient: { select: { name: true } } },
  });
  return links.map(({ id, patient }) => ({ id, name: patient.name }));
}

export async function setPracticePatientLink(professionalId: string, id: string, linkId: string | null) {
  const where = activePatient(professionalId, id);
  await prisma.$transaction(async (tx) => {
    await lockTransaction(tx, `practice-agenda:${professionalId}`);
    if (linkId) {
      // A revogação grava nesta mesma linha. Mantemos o vínculo ativo até concluir a associação.
      const activeLink = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "TherapistLink"
        WHERE id = ${linkId}::uuid AND "therapistId" = ${professionalId}::uuid AND "revokedAt" IS NULL
        FOR SHARE
      `;
      if (!activeLink.length) throw unavailableLink();
    }
    const saved = await tx.practicePatient.findFirst({ where, select: { linkId: true } });
    const result = await tx.practicePatient.updateMany({ where, data: { linkId } });
    if (result.count === 0) throw unavailable();
    if (saved?.linkId && saved.linkId !== linkId) {
      const invitations = { consultation: { practicePatientId: id }, linkId: saved.linkId };
      await tx.practiceConsultationInvite.updateMany({
        where: { ...invitations, status: 'PENDING' },
        data: { status: 'WITHDRAWN', withdrawnAt: new Date() },
      });
      await tx.practiceConsultationInvite.updateMany({
        where: { ...invitations, status: 'ACCEPTED' },
        data: { appointmentId: null },
      });
    }
  });
}
