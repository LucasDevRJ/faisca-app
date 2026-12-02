import { AppError } from '../../errors/app-error.js';
import { Prisma, type SessionPriority } from '../../generated/prisma/client.js';
import { todayInAppZone, nowTimeInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import type { PatientLinkAccess } from '../../middlewares/require-patient-access.js';
import { loadAgenda } from '../appointments/appointments.service.js';
import { cycleFor, nextCycleChangeAt } from '../appointments/sessions.js';
import { coversArea } from '../auth/privacy.js';
import { activityChangedAt, READ_ACCESS, readAtByRecord, readStatusOf } from '../read-marks/read-marks.service.js';
import { READ_TYPES, type ReadType } from '../read-marks/read-marks.schema.js';
import { delegate, summary } from '../record-links/record-access.js';
import { priorityCycleDates } from './priority-cycles.js';
import type { PriorityInput, PriorityQuery } from './session-priorities.schema.js';

type Viewer = { privacyVersion: string | null; therapistId?: string; link?: PatientLinkAccess };
type Target = { type: ReadType; id: string };
type Selection = Target & { mark: SessionPriority };
type RecordRow = Record<string, unknown> & { id: string; updatedAt: Date; createdAt?: Date; respondedAt?: Date | null };

function key({ type, id }: Target) {
  return `${type}:${id}`;
}

function canRead(type: ReadType, viewer: Viewer) {
  const { privacy, shared } = READ_ACCESS[type];
  return (!viewer.link || viewer.link.sharedAreas.includes(shared))
    && (!privacy || (coversArea(viewer.privacyVersion, privacy) && (!viewer.link || coversArea(viewer.link.patientPrivacyVersion, privacy))));
}

function forbidden() {
  return new AppError(403, 'FORBIDDEN', 'Você não tem acesso aos registros deste paciente.');
}

function notFound() {
  return new AppError(404, 'RECORD_NOT_FOUND', 'Registro não encontrado.');
}

function selection(mark: SessionPriority): Selection {
  for (const type of READ_TYPES) {
    const id = mark[READ_ACCESS[type].column];
    if (id) return { type, id, mark };
  }
  throw new Error('A marca da pauta precisa apontar para um registro.');
}

function canSeeAgenda(viewer: Viewer) {
  return !viewer.link || (
    viewer.link.sharedAreas.includes('APPOINTMENTS')
    && coversArea(viewer.privacyVersion, 'appointmentSchedule')
    && coversArea(viewer.link.patientPrivacyVersion, 'appointmentSchedule')
  );
}

function toPublicRecord(type: ReadType, row: RecordRow) {
  if (type === 'ABOUT_ME') {
    return { type, id: row.id, title: 'Sobre mim', date: todayInAppZone(row.updatedAt) };
  }
  if (type === 'TASK') {
    return { type, id: row.id, title: String(row.title ?? 'Tarefa'), date: todayInAppZone(row.respondedAt ?? row.updatedAt) };
  }
  const { id, title, date, parentId } = summary(type, row);
  return { type, id, title, date, ...(parentId && { parentId }) };
}

async function list(userId: string, viewer: Viewer, query: PriorityQuery) {
  if (viewer.link && viewer.link.kind !== 'PSICOLOGIA') throw forbidden();

  // Filtra o alvo antes de interpretar a pauta. Datas e contagens nunca carregam marcas
  // de áreas fechadas para esta profissional.
  const types = READ_TYPES.filter((type) => canRead(type, viewer));
  if (!types.length) return { records: [], history: [], nextChangeAt: null };
  const marks = await prisma.sessionPriority.findMany({
    where: { userId, OR: types.map((type) => ({ [READ_ACCESS[type].column]: { not: null } })) },
    orderBy: [{ markedAt: 'asc' }, { id: 'asc' }],
  });
  if (!marks.length) return { records: [], history: [], nextChangeAt: null };

  const targets = marks.map(selection);
  const now = new Date();
  const agenda = await loadAgenda(prisma, userId);
  const ended = priorityCycleDates(marks, agenda, now);
  const showDate = canSeeAgenda(viewer);
  const archiveDays = new Map<string, string>();
  for (const { mark } of targets) {
    const day = ended.get(mark.id);
    if (day && !archiveDays.has(day)) archiveDays.set(day, mark.id);
  }
  const archiveDay = query.archive ? ended.get(query.archive) : undefined;
  if (query.archive && !archiveDay) {
    throw new AppError(404, 'PRIORITY_ARCHIVE_NOT_FOUND', 'Pauta anterior não encontrada.');
  }
  const selected = targets.filter(({ mark }) => ended.get(mark.id) === archiveDay);

  const entries = (await Promise.all(types.map(async (type) => {
    const relevant = [...new Map(selected.filter((target) => target.type === type).map((target) => [target.id, target])).values()];
    if (!relevant.length) return [];
    const ids = relevant.map(({ id }) => id);
    const [rows, readAt] = await Promise.all([
      delegate(type).findMany({
        where: { userId, id: { in: ids }, ...(type === 'TASK' && { respondedAt: { not: null } }) },
        ...(type === 'ACTIVITY' && { include: { readRequest: { select: { requestedAt: true } } } }),
      }) as Promise<RecordRow[]>,
      viewer.therapistId ? readAtByRecord(viewer.therapistId, type, ids) : undefined,
    ]);
    return rows.map((row) => {
      const requestedAt = (row.readRequest as { requestedAt: Date } | null | undefined)?.requestedAt;
      const updatedAt = requestedAt ? activityChangedAt(row.updatedAt, requestedAt) : row.updatedAt;
      const at = readAt?.get(row.id);
      const record = {
        ...toPublicRecord(type, row),
        ...(readAt && { readStatus: readStatusOf(at, updatedAt), readAt: at?.toISOString() ?? null }),
      };
      const sortAt = type === 'ABOUT_ME' || type === 'TASK' ? row.updatedAt : row.createdAt ?? row.updatedAt;
      return { record, sortAt: sortAt.getTime() };
    });
  }))).flat().sort((a, b) => a.record.date.localeCompare(b.record.date) || a.sortAt - b.sortAt || key(a.record).localeCompare(key(b.record)));

  const today = todayInAppZone(now);
  const cycle = showDate && !query.archive ? cycleFor(agenda, today, today, nowTimeInAppZone(now), true) : null;
  return {
    records: entries.map(({ record }) => record),
    history: [...archiveDays].reverse().map(([day, id]) => ({ id, date: showDate ? day : null })),
    nextChangeAt: cycle ? nextCycleChangeAt(cycle, today) : null,
  };
}

async function set(userId: string, privacyVersion: string | null, input: PriorityInput) {
  const { type, id, marked } = input;
  if (!canRead(type, { privacyVersion })) {
    throw new AppError(403, 'PRIVACY_CONSENT_REQUIRED', 'Leia e aceite o aviso de privacidade para usar esta área.');
  }

  const column = READ_ACCESS[type].column;
  try {
    await prisma.$transaction(async (tx) => {
      // Mudanças da pauta do mesmo paciente são idempotentes, inclusive em abas concorrentes.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 1))`;
      const row = await delegate(type, tx).findFirst({
        where: { id, ...(type === 'TASK' && { respondedAt: { not: null } }) },
        select: { userId: true },
      });
      if (!row) throw notFound();
      if (row.userId !== userId) throw forbidden();

      const now = new Date();
      const marks = await tx.sessionPriority.findMany({ where: { userId, [column]: id } });
      const ended = marks.length ? priorityCycleDates(marks, await loadAgenda(tx, userId), now) : new Map<string, string>();
      const current = marks.filter((mark) => !ended.has(mark.id));
      if (marked && !current.length) {
        await tx.sessionPriority.create({ data: { userId, [column]: id, markedAt: now } });
      } else if (!marked && current.length) {
        await tx.sessionPriority.deleteMany({ where: { userId, id: { in: current.map((mark) => mark.id) } } });
      }
    });
  } catch (error) {
    // A referência pode desaparecer se o registro for apagado entre a conferência e a gravação.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') throw notFound();
    throw error;
  }
}

export const sessionPriorities = { list, set };
