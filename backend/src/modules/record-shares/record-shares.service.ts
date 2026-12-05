import { AppError } from '../../errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { ACCESS, MODEL, canReadLinkedRecordType, delegate, hasBoxContent, recordLocation } from '../record-links/record-access.js';
import { lockRecordLinksForPatient } from '../record-links/record-links.cleanup.js';
import type { CreateRecordShare, ShareRecord } from './record-shares.schema.js';

const unavailable = () => new AppError(403, 'RECORD_SHARE_UNAVAILABLE', 'Este link está indisponível.');

const linkAccess = {
  id: true, patientId: true, kind: true, sharedAreas: true,
  patient: { select: { privacyVersion: true, hasPatientProfile: true } },
  therapist: { select: { name: true, privacyVersion: true, hasTherapistProfile: true } },
} satisfies Prisma.TherapistLinkSelect;

async function findRecord(patientId: string, { recordType, recordId }: ShareRecord, db: Prisma.TransactionClient = prisma) {
  const date = MODEL[recordType][1];
  const select = {
    id: true, [date]: true,
    ...(recordType === 'PLAN_ENTRY' && { planId: true }),
    ...(recordType === 'MEDICATION' && { medication: true }),
    ...(recordType === 'SLEEP_MOOD' && { bedTime: true, wakeTime: true, sleepQuality: true, mood: true, moodWord: true }),
  };
  const row = await delegate(recordType, db).findFirst({ where: { id: recordId, userId: patientId }, select });
  if (!row || !hasBoxContent(recordType, row)) throw unavailable();
  const location = recordLocation(recordType, row);
  // Planos e tarefas usam a data local de criação. Os outros tipos já guardam só o dia.
  if (row.createdAt instanceof Date) location.date = todayInAppZone(row.createdAt);
  return location;
}

type LinkAccess = Prisma.TherapistLinkGetPayload<{ select: typeof linkAccess }>;

function blockedReason(link: LinkAccess, type: ShareRecord['recordType'], date?: string) {
  if (!link.sharedAreas.includes(ACCESS[type].shared)) return 'AREA_NOT_SHARED' as const;
  if (!canReadLinkedRecordType(link, type)) return 'PRIVACY_REQUIRED' as const;
  // A visão da psiquiatra usa períodos que terminam até hoje (DEC-099).
  if (link.kind === 'PSIQUIATRIA' && date && date > todayInAppZone()) return 'OUTSIDE_PERIOD' as const;
  return null;
}

export function createRecordSharesService() {
  return {
    async recipients(patientId: string, record: ShareRecord) {
      const { date } = await findRecord(patientId, record);
      const links = await prisma.therapistLink.findMany({
        where: { patientId, revokedAt: null, therapist: { hasTherapistProfile: true } },
        select: linkAccess,
        orderBy: { kind: 'asc' },
      });
      return links.map((link) => ({ linkId: link.id, name: link.therapist.name, kind: link.kind, blockedReason: blockedReason(link, record.recordType, date) }));
    },

    async create(patientId: string, input: CreateRecordShare) {
      return prisma.$transaction(async (tx) => {
        // A criação e a exclusão do registro usam o mesmo lock. Um link por registro e vínculo.
        await lockRecordLinksForPatient(tx, patientId);
        const link = await tx.therapistLink.findFirst({
          where: { id: input.linkId, patientId, revokedAt: null, therapist: { hasTherapistProfile: true } },
          select: linkAccess,
        });
        if (!link) throw unavailable();
        const { date } = await findRecord(patientId, input, tx);
        if (blockedReason(link, input.recordType, date)) throw unavailable();
        const key = { linkId: link.id, recordType: input.recordType, recordId: input.recordId };
        return tx.recordShare.upsert({
          where: { linkId_recordType_recordId: key }, create: key, update: {}, select: { id: true },
        });
      });
    },

    async resolve(therapistId: string, shareId: string) {
      return prisma.$transaction(async (tx) => {
        // A referência opaca só encontra o vínculo da profissional autenticada, ainda ativo.
        const share = await tx.recordShare.findFirst({
          where: { id: shareId, link: {
            therapistId, revokedAt: null, patient: { hasPatientProfile: true }, therapist: { hasTherapistProfile: true },
          } },
          select: { recordType: true, recordId: true, link: { select: linkAccess } },
        });
        if (!share || blockedReason(share.link, share.recordType)) throw unavailable();
        const record = await findRecord(share.link.patientId, share, tx);
        if (blockedReason(share.link, share.recordType, record.date)) throw unavailable();
        return { patientId: share.link.patientId, record };
      }, { isolationLevel: 'RepeatableRead' });
    },
  };
}

export type RecordSharesService = ReturnType<typeof createRecordSharesService>;
