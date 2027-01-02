import { AppError } from '../../errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import type { AuthSession } from '../../middlewares/require-auth.js';
import { coversArea } from '../auth/privacy.js';
import { ACCESS, delegate, hasBoxContent } from '../record-links/record-access.js';
import type { LinkedRecordType } from '../record-links/record-links.schema.js';
import type { ExportScope } from './account-export.schema.js';

const dates = { createdAt: true, updatedAt: true } as const;
const idDates = { id: true, ...dates } as const;
const idCreated = { id: true, createdAt: true } as const;
const PAGE_SIZE = 200;
// O texto é compartilhado pelas duas versões do arquivo. Os binários são lidos um por vez.
const MAX_TEXT_BYTES = 24 * 1024 * 1024;

export type ExportSection = { key: string; title: string; rows: unknown[] };
export type ExportData = { schemaVersion: 1; exportedAt: string; scope: ExportScope; sections: ExportSection[] };
export type ExportLink = { id: string; patientId: string; therapistId: string; revokedAt: Date | null;
  patient: { privacyVersion: string | null; hasPatientProfile: boolean };
  therapist: { privacyVersion: string | null; hasTherapistProfile: boolean } };

export const exportParticipants = {
  patient: { select: { privacyVersion: true, hasPatientProfile: true } },
  therapist: { select: { privacyVersion: true, hasTherapistProfile: true } },
} as const;

export function conversationAvailable(link: ExportLink, userId: string) {
  return (link.patientId === userId || link.therapistId === userId) && link.revokedAt === null
    && link.patient.hasPatientProfile && link.therapist.hasTherapistProfile
    && coversArea(link.patient.privacyVersion, 'messages') && coversArea(link.therapist.privacyVersion, 'messages');
}

export function exportTooLarge() {
  return new AppError(413, 'EXPORT_TOO_LARGE', 'A cópia completa é grande demais. Tente baixar por partes. Se precisar, fale com a equipe do Faísca.');
}

export function createExportData(scope: ExportScope) {
  const data: ExportData = { schemaVersion: 1, exportedAt: new Date().toISOString(), scope, sections: [] };
  let bytes = 0;
  function add(key: string, title: string, rows: unknown[]) {
    bytes += Buffer.byteLength(JSON.stringify(rows));
    if (bytes > MAX_TEXT_BYTES) throw exportTooLarge();
    data.sections.push({ key, title, rows });
  }
  async function pages<T>(key: string, title: string, query: (page: { take: number; skip: number }) => Promise<T[]>) {
    const rows: T[] = [];
    let skip = 0;
    for (;;) {
      const batch = await query({ take: PAGE_SIZE, skip });
      // Conferir a cada página, antes de acumular o próximo lote na memória.
      bytes += Buffer.byteLength(JSON.stringify(batch));
      if (bytes > MAX_TEXT_BYTES) throw exportTooLarge();
      rows.push(...batch);
      if (batch.length < PAGE_SIZE) break;
      skip += batch.length;
    }
    data.sections.push({ key, title, rows });
  }
  return { data, add, pages };
}

type Collector = ReturnType<typeof createExportData>;

const accountSelect = {
  name: true, email: true, fullName: true, hasPatientProfile: true, hasTherapistProfile: true,
  professionalKind: true, councilNumber: true, emailConfirmedAt: true, privacyVersion: true, privacyAcceptedAt: true,
  palette: true, directLanguage: true, oneThingAtATime: true, comfortableReading: true, noTimePressure: true,
  reducedMotion: true, livelyMotion: true, tracksMedication: true, listsMedications: true,
  messageEmailEnabled: true, messagePushEnabled: true, messageRecordTopicsEnabled: true,
  loginAlertEnabled: true, announcementEmailsEnabled: true, announcementEmailsEnabledAt: true,
  tipsDisabled: true, seenAnnouncement: true, hasLoggedIn: true, twoFactorEmail: true, totpEnabledAt: true,
  aiJourneyConsentAt: true, ...dates,
} satisfies Prisma.UserSelect;

export async function collectAccount(tx: Prisma.TransactionClient, userId: string, out: Collector) {
  const account = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: accountSelect });
  out.add('account', 'Conta e preferências', [account]);
  const reminders = await tx.reminderSettings.findUnique({ where: { userId }, select: {
    channel: true, morningEnabled: true, morningTime: true, eveningEnabled: true, eveningTime: true,
    quietHoursEnabled: true, quietStart: true, quietEnd: true, pausedUntil: true, ...dates,
  } });
  out.add('reminders', 'Lembretes', reminders ? [reminders] : []);
  await out.pages('notifications', 'Histórico de avisos', (p) => tx.notificationLog.findMany({ where: { userId }, ...p, orderBy: { id: 'asc' },
    select: { type: true, referenceDate: true, channelUsed: true, sentAt: true } }));
  await out.pages('announcementEmails', 'Novidades por e-mail', (p) => tx.announcementEmailDelivery.findMany({ where: { userId }, ...p, orderBy: { id: 'asc' },
    select: { announcementId: true, status: true, sentAt: true, ...dates } }));
  await out.pages('favoritePhrases', 'Frases favoritas', (p) => tx.favoritePhrase.findMany({ where: { userId }, ...p, orderBy: { id: 'asc' }, select: { phraseId: true, createdAt: true } }));
  await out.pages('seenTips', 'Dicas vistas', (p) => tx.seenTip.findMany({ where: { userId }, ...p, orderBy: { id: 'asc' }, select: { tipId: true, seenAt: true } }));
  await out.pages('helpUsage', 'Uso da ajuda com IA', (p) => tx.helpAssistantUsage.findMany({ where: { userId }, ...p, orderBy: { day: 'asc' },
    select: { day: true, count: true, consentVersion: true, consentedAt: true } }));
  await out.pages('textReviewUsage', 'Uso da revisão de texto com IA', (p) => tx.aiTextReviewUsage.findMany({ where: { userId }, ...p, orderBy: { day: 'asc' },
    select: { day: true, count: true, consentVersion: true, consentedAt: true } }));
  await out.pages('devices', 'Aparelhos com avisos push', (p) => tx.pushSubscription.findMany({ where: { userId }, ...p, orderBy: { id: 'asc' }, select: dates }));
  await out.pages('practicePrivacy', 'Aceites do Consultório', (p) => tx.practicePrivacyAcceptance.findMany({ where: { professionalId: userId }, ...p, orderBy: { version: 'asc' },
    select: { version: true, acceptedAt: true } }));
  // Apenas datas/tipos: hashes, credenciais, chaves push, desafios e segredos nunca entram na cópia.
  await out.pages('accountSecurity', 'Eventos de segurança da conta', (p) => tx.authToken.findMany({ where: { userId }, ...p, orderBy: { id: 'asc' },
    select: { type: true, createdAt: true, expiresAt: true, usedAt: true } }));
  await out.pages('wrongPasswords', 'Senhas erradas com a conta aberta', (p) => tx.passwordFailure.findMany({ where: { userId }, ...p, orderBy: { sessionId: 'asc' },
    select: { failures: true, lastFailedAt: true } }));
}

const externalLinks = { orderBy: { position: 'asc' }, select: { id: true, position: true, url: true, kind: true, sensitive: true, sensitiveReason: true, createdAt: true } } as const;

export async function collectRecords(tx: Prisma.TransactionClient, userId: string, out: Collector) {
  const where = { userId };
  await out.pages('activities', 'Atividades', (p) => tx.activity.findMany({ where, ...p, orderBy: { id: 'asc' }, select: {
    ...idDates, activityDate: true, name: true, status: true, wantBefore: true, pleasure: true,
    achievement: true, observation: true, completedAt: true, photosDeadlineAt: true,
    readRequest: { select: { requestedAt: true } },
  } }));
  await out.pages('thoughts', 'Pensamentos', (p) => tx.thoughtRecord.findMany({ where, ...p, orderBy: { id: 'asc' }, select: {
    ...idDates, situationDate: true, situation: true, automaticThought: true, beliefLevel: true, behavior: true, consequence: true,
    alternativeExplanation: true, alternativeAddedAt: true, alternativeDeadlineAt: true, externalVideoUrl: true,
    externalLinkKind: true, externalLinkSensitive: true, externalLinkSensitiveReason: true, externalLinks,
    emotions: { select: { emotion: true, intensity: true, intensityAfter: true, otherLabel: true } },
  } }));
  await out.pages('tension', 'Episódios de tensão', (p) => tx.tensionEpisode.findMany({ where, ...p, orderBy: { id: 'asc' }, select: {
    ...idDates, episodeDate: true, episodeTime: true, situation: true, tensionLevel: true, vocalizeUrge: true,
    behavior: true, consequence: true, externalVideoUrl: true, externalLinkKind: true, externalLinkSensitive: true,
    externalLinkSensitiveReason: true, externalLinks,
  } }));
  await out.pages('actions', 'Ação', (p) => tx.behavioralAction.findMany({ where, ...p, orderBy: { id: 'asc' }, select: {
    ...idDates, actionDate: true, name: true, category: true, status: true, expectation: true, pleasure: true,
    achievement: true, observation: true, evaluatedAt: true, photosDeadlineAt: true,
  } }));
  await out.pages('plans', 'Meus Planos', (p) => tx.plan.findMany({ where, ...p, orderBy: { id: 'asc' }, select: { ...idDates, title: true, questions: true, archivedAt: true } }));
  await out.pages('planEntries', 'Registros de planos', (p) => tx.planEntry.findMany({ where: { userId, plan: where }, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, planId: true, entryDate: true, entryTime: true, questions: true, answers: true } }));
  await out.pages('tasks', 'Tarefas', (p) => tx.homeworkTask.findMany({ where, ...p, orderBy: { id: 'asc' }, select: {
    ...idDates, title: true, description: true, agreedLinkId: true, responseStatus: true, responseText: true, respondedAt: true, responseDeadlineAt: true,
  } }));
  await out.pages('dailyCheckIns', 'Sono, humor e remédio do dia', (p) => tx.dailyCheckIn.findMany({ where, ...p, orderBy: { id: 'asc' }, select: {
    ...idDates, checkInDate: true, bedTime: true, wakeTime: true, sleepQuality: true, mood: true, moodWord: true, medication: true,
  } }));
  await out.pages('medications', 'Remédios', (p) => tx.medication.findMany({ where, ...p, orderBy: { id: 'asc' }, select: { ...idDates, name: true, schedule: true } }));
  await out.pages('medicationChanges', 'Mudanças de remédios', (p) => tx.medicationChange.findMany({ where: { medication: where }, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, medicationId: true, kind: true, changeDate: true, dose: true, note: true } }));
  await out.pages('symptoms', 'O que sinto', (p) => tx.symptom.findMany({ where, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, description: true, startedOn: true, endedOn: true, medicationId: true, note: true } }));
  await out.pages('symptomChecks', 'Registros de sintomas', (p) => tx.symptomCheck.findMany({ where: { symptom: where }, ...p, orderBy: { id: 'asc' },
    select: { ...idCreated, symptomId: true, checkedOn: true, intensity: true } }));
  const about = await tx.patientAbout.findUnique({ where, select: { ...idDates, aboutMe: true, goals: true, habits: true } });
  out.add('about', 'Sobre mim', about ? [about] : []);
  await out.pages('appointments', 'Consultas', (p) => tx.appointment.findMany({ where, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, appointmentDate: true, appointmentTime: true } }));
  await out.pages('schedules', 'Consultas recorrentes', (p) => tx.appointmentSchedule.findMany({ where, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, startDate: true, time: true, frequency: true, endDate: true, endReason: true } }));
  await out.pages('appointmentExceptions', 'Alterações de consultas', (p) => tx.appointmentException.findMany({ where: { schedule: where }, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, scheduleId: true, originalDate: true, type: true, newDate: true, newTime: true, reason: true } }));
  await out.pages('therapyPauses', 'Pausas de terapia', (p) => tx.therapyPause.findMany({ where, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, startDate: true, returnDate: true } }));
  await out.pages('recordLinks', 'Registros relacionados', (p) => tx.recordLink.findMany({ where, ...p, orderBy: { id: 'asc' }, select: {
    ...idCreated, sourceType: true, sourceId: true, targetType: true, targetId: true, kind: true,
    mentions: { select: { sourceType: true, sourceId: true, field: true, offset: true, order: true } },
  } }));
  await out.pages('priorities', 'Prioridades para a sessão', (p) => tx.sessionPriority.findMany({ where, ...p, orderBy: { id: 'asc' }, select: {
    id: true, markedAt: true, thoughtRecordId: true, tensionEpisodeId: true, actionId: true, aboutId: true, planEntryId: true, taskId: true, activityId: true,
  } }));
}

export async function collectCommunication(tx: Prisma.TransactionClient, userId: string, out: Collector) {
  const links = await tx.therapistLink.findMany({
    where: { OR: [{ patientId: userId }, { therapistId: userId }] }, orderBy: { id: 'asc' },
    select: { id: true, patientId: true, therapistId: true, revokedAt: true, method: true, kind: true, createdAt: true,
      sharedAreas: true, readReceiptsRequestedAt: true, readReceiptsSharedAt: true, readReceiptsNotNowAt: true,
      patientMessagesSeenAt: true, therapistMessagesSeenAt: true, aiSynthesisConsentAt: true, aiSynthesisPatientVisible: true,
      aiJourneySharedAt: true, ...exportParticipants },
  });
  out.add('links', 'Vínculos e compartilhamento', links.map((link) => ({
    id: link.id, role: link.patientId === userId ? 'PATIENT' : 'THERAPIST', method: link.method, kind: link.kind,
    createdAt: link.createdAt, revokedAt: link.revokedAt,
    ...(link.patientId === userId ? { sharedAreas: link.sharedAreas, readReceiptsRequestedAt: link.readReceiptsRequestedAt,
      messagesSeenAt: link.patientMessagesSeenAt, aiSynthesisConsentAt: link.aiSynthesisConsentAt,
      aiJourneySharedAt: link.aiJourneySharedAt } : { readReceiptsSharedAt: link.readReceiptsSharedAt,
      readReceiptsNotNowAt: link.readReceiptsNotNowAt, messagesSeenAt: link.therapistMessagesSeenAt,
      aiSynthesisPatientVisible: link.aiSynthesisPatientVisible }),
  })));
  const available = links.filter((link) => conversationAvailable(link, userId));
  const availableById = new Map(available.map((link) => [link.id, link]));
  await out.pages('messages', 'Conversas privadas acessíveis', async (p) => {
    const rows = await tx.privateMessage.findMany({ where: { linkId: { in: available.map((link) => link.id) } }, ...p, orderBy: { id: 'asc' },
      select: { id: true, linkId: true, sentByPatient: true, topic: true, body: true, createdAt: true, recordType: true, recordId: true } });
    const idsByType = new Map<LinkedRecordType, Set<string>>();
    for (const row of rows) {
      const link = availableById.get(row.linkId);
      if (link?.patientId !== userId || !row.recordType || !row.recordId) continue;
      const area = ACCESS[row.recordType].privacy;
      if (area && !coversArea(link.patient.privacyVersion, area)) continue;
      const ids = idsByType.get(row.recordType) ?? new Set<string>();
      ids.add(row.recordId); idsByType.set(row.recordType, ids);
    }
    const ownRefs = new Set<string>();
    for (const [type, ids] of idsByType) {
      const daily = type === 'MEDICATION' || type === 'SLEEP_MOOD';
      const found = await delegate(type, tx).findMany({ where: { id: { in: [...ids] }, userId },
        select: { id: true, ...(daily && { medication: true, bedTime: true, wakeTime: true, sleepQuality: true, mood: true, moodWord: true }) } });
      for (const record of found) if (hasBoxContent(type, record)) ownRefs.add(`${type}:${record.id}`);
    }
    return rows.map(({ sentByPatient, recordType, recordId, ...row }) => {
      const patient = availableById.get(row.linkId)?.patientId === userId;
      return { ...row, mine: sentByPatient === patient, ...(patient && recordType && recordId && ownRefs.has(`${recordType}:${recordId}`)
        ? { recordType, recordId } : {}) };
    });
  });
  await out.pages('invites', 'Convites enviados', (p) => tx.linkInvite.findMany({ where: { patientId: userId }, ...p, orderBy: { id: 'asc' },
    select: { ...idCreated, acceptedAt: true, canceledAt: true } }));
  await out.pages('recordShares', 'Compartilhamentos de registros', (p) => tx.recordShare.findMany({ where: { link: { patientId: userId } }, ...p, orderBy: { id: 'asc' },
    select: { linkId: true, recordType: true, recordId: true } }));
  await out.pages('therapistNotices', 'Avisos próprios da profissional', (p) => tx.therapistNotice.findMany({ where: { therapistId: userId }, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, body: true } }));
  await out.pages('noticesSeen', 'Avisos vistos', (p) => tx.noticeSeen.findMany({ where: { patientId: userId }, ...p, orderBy: { noticeId: 'asc' }, select: { seenAt: true } }));
  await out.pages('teamNoticesSeen', 'Avisos da equipe vistos', (p) => tx.teamNoticeSeen.findMany({ where: { therapistId: userId }, ...p, orderBy: { noticeId: 'asc' }, select: { seenAt: true } }));
  await out.pages('teamNoticesAuthored', 'Avisos próprios da equipe', (p) => tx.teamNotice.findMany({ where: { authorId: userId }, ...p, orderBy: { id: 'asc' }, select: { ...idDates, body: true } }));
  await out.pages('ownReadMarks', 'Minhas marcações de leitura como profissional', (p) => tx.readMark.findMany({ where: { therapistId: userId }, ...p, orderBy: { id: 'asc' }, select: { readAt: true } }));
  const account = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { privacyVersion: true, hasTherapistProfile: true } });
  if (account.hasTherapistProfile && coversArea(account.privacyVersion, 'teamSupport')) {
    await out.pages('teamMessages', 'Conversa própria com a equipe', (p) => tx.teamMessage.findMany({ where: { conversation: { therapistId: userId } }, ...p, orderBy: { id: 'asc' },
      select: { id: true, senderRole: true, topic: true, body: true, createdAt: true } }));
  }
  const community = await tx.community.findUnique({ where: { therapistId: userId }, select: { id: true, announcedModerator: true, therapistModerationEnabled: true, therapistAvatarKey: true, createdAt: true } });
  out.add('ownedCommunity', 'Comunidade própria', community ? [community] : []);
  await out.pages('memberships', 'Participações na comunidade', (p) => tx.communityMembership.findMany({ where: { patientId: userId }, ...p, orderBy: { id: 'asc' }, select: {
    ...idDates, communityId: true, displayName: true, avatarKey: true, status: true, adultConfirmedAt: true, acceptedRulesAt: true,
    announceOnJoin: true, requestedAt: true, invitedAt: true, joinedAt: true, leftAt: true,
  } }));
  await out.pages('communityPosts', 'Publicações próprias', (p) => tx.communityPost.findMany({ where: { authorId: userId }, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, communityId: true, authorKind: true, authorDisplayName: true, body: true, status: true, moderationMessage: true, reviewedAt: true } }));
  await out.pages('communityComments', 'Comentários próprios', (p) => tx.communityComment.findMany({ where: { authorId: userId }, ...p, orderBy: { id: 'asc' },
    select: { ...idDates, postId: true, authorKind: true, authorDisplayName: true, body: true, status: true, moderationMessage: true, reviewedAt: true } }));
  await out.pages('communityReports', 'Denúncias próprias', (p) => tx.communityReport.findMany({ where: { reporterId: userId }, ...p, orderBy: { id: 'asc' },
    select: { ...idCreated, postId: true, commentId: true, reason: true, details: true, status: true, reviewedAt: true } }));
  return available.map((link) => link.id);
}

export async function assertExportSession(session: AuthSession) {
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: {
    sessionVersion: true, emailConfirmedAt: true, twoFactorEmail: true, totpEnabledAt: true, privacyVersion: true,
    hasPatientProfile: true, hasTherapistProfile: true,
  } });
  if (!user?.emailConfirmedAt || user.sessionVersion !== session.sessionVersion) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.');
  }
  return user;
}
