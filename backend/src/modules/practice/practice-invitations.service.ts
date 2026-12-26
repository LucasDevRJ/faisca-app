import { AppError } from '../../errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { nowTimeInAppZone, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { addPatientAppointment, lockPatientAgenda } from '../appointments/appointments.service.js';
import {
  activePracticeLink, lockPracticePatient, practiceAgendaWrite, practiceUnavailable,
} from './practice-agenda.service.js';
import { isPracticeInvited } from './practice-invitation.js';
import { practicePrivacyNotice, versionsCovering } from './practice-privacy.js';

const providerSelect = {
  name: true,
  email: true,
  hasTherapistProfile: true,
  professionalKind: true,
  twoFactorEmail: true,
  totpEnabledAt: true,
  practicePrivacyAcceptances: { select: { version: true } },
} satisfies Prisma.UserSelect;
type Provider = Prisma.UserGetPayload<{ select: typeof providerSelect }>;

function availableProvider(provider: Provider) {
  // O aviso dos registros de sessão (DEC-193) não muda nada nos convites: enquanto a profissional não o
  // aceita, os convites que ela já mandou continuam disponíveis para os pacientes.
  const accepted = versionsCovering(practicePrivacyNotice);
  return isPracticeInvited(provider)
    && (provider.twoFactorEmail || provider.totpEnabledAt !== null)
    && provider.practicePrivacyAcceptances.some(({ version }) => accepted.includes(version));
}

export async function listPatientConsultationInvites(patientId: string) {
  const now = new Date();
  const invites = await prisma.practiceConsultationInvite.findMany({
    where: {
      startsAt: { gt: now },
      status: { in: ['PENDING', 'WITHDRAWN'] },
      link: { patientId, revokedAt: null },
    },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true, startsAt: true, status: true, linkId: true, revision: true,
      consultation: {
        select: { revision: true, cancelledAt: true, practicePatient: { select: { linkId: true, professionalId: true } } },
      },
      link: { select: { therapistId: true, therapist: { select: providerSelect } } },
    },
  });
  return invites.filter(({ link, linkId, consultation, status, revision }) =>
    consultation.practicePatient.linkId === linkId
    && consultation.practicePatient.professionalId === link.therapistId
    && availableProvider(link.therapist)
    // Uma remarcação aparece pelo convite atual. Uma desmarcação aparece só uma vez.
    && revision === consultation.revision
    && (status === 'PENDING' ? !consultation.cancelledAt : Boolean(consultation.cancelledAt)),
  ).map(({ id, startsAt, link, status }) => ({ id, startsAt, professionalName: link.therapist.name, status }));
}

export async function respondToPracticeInvitation(patientId: string, id: string, decision: 'ACCEPT' | 'DECLINE') {
  const owner = await prisma.practiceConsultationInvite.findFirst({
    where: { id, link: { patientId } },
    select: { consultation: { select: { practicePatient: { select: { professionalId: true } } } } },
  });
  if (!owner) throw practiceUnavailable();
  const professionalId = owner.consultation.practicePatient.professionalId;
  return practiceAgendaWrite(professionalId, async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${professionalId}::uuid FOR SHARE`;
    const invite = await tx.practiceConsultationInvite.findFirst({
      where: { id, link: { patientId, therapistId: professionalId } },
      include: { consultation: true, link: { select: { therapist: { select: providerSelect } } } },
    });
    if (!invite) throw practiceUnavailable();
    const patient = await lockPracticePatient(tx, professionalId, invite.consultation.practicePatientId);
    const link = patient.linkId === invite.linkId ? await activePracticeLink(tx, professionalId, invite.linkId) : null;
    if (link?.patientId !== patientId || !availableProvider(invite.link.therapist)) throw practiceUnavailable();
    const next = decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED';
    if (invite.status === next) return;
    if (decision === 'ACCEPT') await lockPatientAgenda(tx, patientId);
    if (invite.status !== 'PENDING' || invite.consultation.cancelledAt || invite.revision !== invite.consultation.revision
        || invite.startsAt <= new Date()) {
      throw new AppError(409, 'PRACTICE_INVITE_EXPIRED', 'Esse convite não está mais disponível.');
    }
    const appointment = decision === 'ACCEPT' ? await addPatientAppointment(tx, patientId, {
      appointmentDate: todayInAppZone(invite.startsAt),
      appointmentTime: nowTimeInAppZone(invite.startsAt),
    }) : null;
    await tx.practiceConsultationInvite.update({
      where: { id }, data: { status: next, appointmentId: appointment?.id ?? null },
    });
  });
}
