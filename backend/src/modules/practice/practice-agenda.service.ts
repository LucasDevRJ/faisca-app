import { AppError } from '../../errors/app-error.js';
import { Prisma } from '../../generated/prisma/client.js';
import { addDays, nowTimeInAppZone, startOfDayInAppZone, todayInAppZone } from '../../lib/dates.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { lockTransaction } from '../../lib/transaction-lock.js';
import { lockPatientAgenda } from '../appointments/appointments.service.js';
import type { MovePracticeConsultation, NewPracticeConsultation, PracticeAgendaQuery } from './practice-agenda.schema.js';
import { assertNotArchived } from './practice-patients.service.js';

const MAX_DAYS_AHEAD = 365;
const MINUTE = 60_000;

export function practiceUnavailable() {
  return new AppError(403, 'FORBIDDEN', 'Você não tem acesso a esta consulta.');
}

export function practiceAgendaWrite<T>(professionalId: string, run: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await lockTransaction(tx, `practice-agenda:${professionalId}`);
    return run(tx);
  }).catch((error: unknown) => {
    if (error instanceof AppError) throw error;
    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : 'UNKNOWN';
    if (code === 'P2034') throw changed();
    logger.error({ code }, 'Falha ao gravar na agenda do Consultório');
    throw new AppError(500, 'INTERNAL_ERROR', 'Não foi possível salvar a consulta.');
  });
}

function changed() {
  return new AppError(409, 'PRACTICE_CONSULTATION_CHANGED', 'A consulta mudou. Atualize a agenda e tente de novo.');
}

function appointmentStarted(startsAt: Date, now: Date) {
  if (startsAt <= now) {
    throw new AppError(409, 'PRACTICE_CONSULTATION_STARTED', 'O horário da consulta já passou.');
  }
}

function toSlot(date: string, time: string, duration: number, now: Date) {
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  const dayStart = startOfDayInAppZone(date);
  const startsAt = new Date(dayStart.getTime() + (hour * 60 + minute) * MINUTE);
  const endsAt = new Date(startsAt.getTime() + duration * MINUTE);
  if (todayInAppZone(startsAt) !== date || nowTimeInAppZone(startsAt) !== time
      || endsAt > startOfDayInAppZone(addDays(date, 1))) {
    throw new AppError(400, 'PRACTICE_INVALID_HOURS', 'Escolha um horário válido que termine no mesmo dia.');
  }
  if (date > addDays(todayInAppZone(now), MAX_DAYS_AHEAD)) {
    throw new AppError(400, 'PRACTICE_DATE_TOO_FAR', 'Escolha uma data em até 365 dias.');
  }
  appointmentStarted(startsAt, now);
  return { startsAt, endsAt };
}

function desiredDates(input: NewPracticeConsultation, now: Date) {
  if (input.date < todayInAppZone(now)) {
    throw new AppError(400, 'PRACTICE_DATE_IN_PAST', 'Escolha uma data de hoje em diante.');
  }
  if (!input.recurrence) return [input.date];
  const { frequency, until } = input.recurrence;
  if (until < input.date || until > addDays(todayInAppZone(now), MAX_DAYS_AHEAD)) {
    throw new AppError(400, 'PRACTICE_INVALID_RECURRENCE', 'Escolha uma data final a partir da primeira consulta e em até 365 dias.');
  }
  const dates: string[] = [];
  for (let date = input.date; date <= until; date = addDays(date, frequency === 'SEMANAL' ? 7 : 14)) dates.push(date);
  return dates;
}

type Slot = ReturnType<typeof toSlot>;
async function assertSlotsFree(tx: Prisma.TransactionClient, professionalId: string, slots: Slot[], skipId?: string) {
  const overlap = await tx.practiceConsultation.findFirst({
    where: {
      ...(skipId ? { id: { not: skipId } } : {}),
      cancelledAt: null,
      practicePatient: { professionalId },
      OR: slots.map(({ startsAt, endsAt }) => ({ startsAt: { lt: endsAt }, endsAt: { gt: startsAt } })),
    },
    select: { id: true },
  });
  if (overlap) throw new AppError(409, 'PRACTICE_TIME_CONFLICT', 'Já tem uma consulta em um desses horários.');
}

export async function lockPracticePatient(tx: Prisma.TransactionClient, professionalId: string, practicePatientId: string) {
  const [patient] = await tx.$queryRaw<{ linkId: string | null; archivedAt: Date | null }[]>`
    SELECT "linkId", "archivedAt" FROM "PracticePatient"
    WHERE id = ${practicePatientId}::uuid AND "professionalId" = ${professionalId}::uuid
    FOR SHARE
  `;
  if (!patient) throw practiceUnavailable();
  return patient;
}

export async function activePracticeLink(tx: Prisma.TransactionClient, professionalId: string, linkId: string) {
  const [link] = await tx.$queryRaw<{ patientId: string }[]>`
    SELECT "patientId" FROM "TherapistLink"
    WHERE id = ${linkId}::uuid AND "therapistId" = ${professionalId}::uuid AND "revokedAt" IS NULL
    FOR SHARE
  `;
  return link ?? null;
}

export async function listPracticeConsultations(professionalId: string, range: PracticeAgendaQuery) {
  const now = new Date();
  const consultations = await prisma.practiceConsultation.findMany({
    where: {
      cancelledAt: null,
      practicePatient: { professionalId },
      startsAt: { gte: startOfDayInAppZone(range.from), lt: startOfDayInAppZone(addDays(range.to, 1)) },
    },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true, revision: true, startsAt: true, endsAt: true, frequency: true,
      practicePatient: { select: { name: true, linkId: true } },
      invitations: {
        orderBy: { revision: 'desc' },
        take: 1,
        select: { status: true, linkId: true, link: { select: { revokedAt: true } } },
      },
    },
  });
  return consultations.map(({ practicePatient, invitations, ...appointment }) => {
    const invite = invitations[0];
    const status = !invite || invite.status === 'WITHDRAWN' ? 'PRIVATE'
      : invite.status === 'PENDING' && (invite.link.revokedAt || invite.linkId !== practicePatient.linkId || appointment.startsAt <= now)
        ? 'EXPIRED'
        : invite.status;
    return { ...appointment, name: practicePatient.name, status };
  });
}

export function schedulePracticeConsultations(professionalId: string, input: NewPracticeConsultation) {
  return practiceAgendaWrite(professionalId, async (tx) => {
    const patient = await lockPracticePatient(tx, professionalId, input.practicePatientId);
    assertNotArchived(patient);
    const now = new Date();
    const slots = desiredDates(input, now).map((date) => toSlot(date, input.time, input.duration, now));
    await assertSlotsFree(tx, professionalId, slots);
    const linkId = patient.linkId && await activePracticeLink(tx, professionalId, patient.linkId) ? patient.linkId : null;
    const consultations = await tx.practiceConsultation.createManyAndReturn({
      data: slots.map((slot) => ({ ...slot, practicePatientId: input.practicePatientId, frequency: input.recurrence?.frequency })),
      select: { id: true, startsAt: true },
    });
    if (linkId) {
      await tx.practiceConsultationInvite.createMany({
        data: consultations.map(({ id, startsAt }) => ({ consultationId: id, startsAt, revision: 1, linkId })),
      });
    }
    return { count: consultations.length };
  });
}

async function ownedConsultation(tx: Prisma.TransactionClient, professionalId: string, id: string) {
  const found = await tx.practiceConsultation.findFirst({
    where: { id, practicePatient: { professionalId } },
  });
  if (!found) throw practiceUnavailable();
  return found;
}

// As alterações atingem apenas o convite original. Religar a ficha a outra pessoa nunca a notifica.
async function withdrawInvitation(
  tx: Prisma.TransactionClient, professionalId: string, consultation: Awaited<ReturnType<typeof ownedConsultation>>, now: Date,
) {
  const patient = await lockPracticePatient(tx, professionalId, consultation.practicePatientId);
  const invitation = await tx.practiceConsultationInvite.findUnique({
    where: { consultationId_revision: { consultationId: consultation.id, revision: consultation.revision } },
  });
  if (!invitation) return null;
  const link = patient.linkId === invitation.linkId ? await activePracticeLink(tx, professionalId, invitation.linkId) : null;
  if (link) {
    await lockPatientAgenda(tx, link.patientId);
    appointmentStarted(consultation.startsAt, new Date());
    // A alteração feita pela pessoa na própria agenda desassocia o convite. Conferir depois do lock.
    const associated = await tx.practiceConsultationInvite.findUnique({
      where: { id: invitation.id },
      select: { appointmentId: true },
    });
    if (associated?.appointmentId) {
      await tx.appointment.deleteMany({ where: { id: associated.appointmentId, userId: link.patientId } });
    }
  }
  await tx.practiceConsultationInvite.update({
    where: { id: invitation.id },
    data: { status: 'WITHDRAWN', withdrawnAt: now, appointmentId: null },
  });
  return link && !patient.archivedAt ? invitation.linkId : null;
}

export function movePracticeAppointment(professionalId: string, id: string, input: MovePracticeConsultation) {
  return practiceAgendaWrite(professionalId, async (tx) => {
    const current = await ownedConsultation(tx, professionalId, id);
    if (current.revision !== input.revision || current.cancelledAt) throw changed();
    const now = new Date();
    appointmentStarted(current.startsAt, now);
    const slot = toSlot(input.date, input.time, input.duration, now);
    if (+slot.startsAt === +current.startsAt && +slot.endsAt === +current.endsAt) return;
    await assertSlotsFree(tx, professionalId, [slot], current.id);
    const linkId = await withdrawInvitation(tx, professionalId, current, now);
    appointmentStarted(current.startsAt, new Date());
    appointmentStarted(slot.startsAt, new Date());
    const revision = current.revision + 1;
    await tx.practiceConsultation.update({ where: { id }, data: { ...slot, revision } });
    if (linkId) {
      await tx.practiceConsultationInvite.create({
        data: { consultationId: id, revision, linkId, startsAt: slot.startsAt },
      });
    }
  });
}

export function cancelPracticeAppointment(professionalId: string, id: string, revision: number) {
  return practiceAgendaWrite(professionalId, async (tx) => {
    const current = await ownedConsultation(tx, professionalId, id);
    if (current.cancelledAt) return;
    if (current.revision !== revision) throw changed();
    const now = new Date();
    appointmentStarted(current.startsAt, now);
    await withdrawInvitation(tx, professionalId, current, now);
    appointmentStarted(current.startsAt, new Date());
    await tx.practiceConsultation.update({ where: { id }, data: { cancelledAt: now } });
  });
}
