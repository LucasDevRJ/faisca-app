import { createHash } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { createAppointmentsService } from '../appointments/appointments.service.js';
import { coversArea } from '../auth/privacy.js';
import { collectReportRecords } from './cycle-report-records.js';
import { renderCycleReport, type ReportPeriod } from './cycle-report-pdf.js';
import { REPORT_AREAS, REPORT_AREA_INFO, type ReportQuery } from './cycle-report.schema.js';

type Audience = { actorId: string; patientId: string; sessionVersion: number; linkId?: string };
const appointments = createAppointmentsService();
let reportsInProgress = 0;

function forbidden() { return new AppError(403, 'FORBIDDEN', 'Você não tem acesso aos registros deste paciente.'); }
function changed() { return new AppError(409, 'REPORT_CHANGED', 'O ciclo ou as áreas disponíveis mudaram. Confira as opções e tente novamente.'); }

async function readContext(db: Prisma.TransactionClient, audience: Audience) {
  const select = { id: true, name: true, hasPatientProfile: true, hasTherapistProfile: true, professionalKind: true, privacyVersion: true, sessionVersion: true, emailConfirmedAt: true } as const;
  const actor = await db.user.findUnique({ where: { id: audience.actorId }, select });
  if (!actor?.emailConfirmedAt || actor.sessionVersion !== audience.sessionVersion) throw new AppError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.');
  const patient = audience.linkId ? await db.user.findUnique({ where: { id: audience.patientId }, select }) : actor;
  if (!patient?.hasPatientProfile) throw forbidden();

  // Reconsulta o vínculo e ambos os aceites na mesma visão do banco usada para buscar os dados.
  const link = audience.linkId ? await db.therapistLink.findFirst({ where: {
    id: audience.linkId, therapistId: actor.id, patientId: patient.id, revokedAt: null, kind: 'PSICOLOGIA',
  }, select: { id: true, sharedAreas: true } }) : null;
  if (audience.linkId && (!actor.hasTherapistProfile || actor.professionalKind !== 'PSICOLOGIA' || !link?.sharedAreas.includes('APPOINTMENTS'))) throw forbidden();
  if (!audience.linkId && actor.id !== audience.patientId) throw forbidden();

  const areas = REPORT_AREAS.filter((area) => {
    const privacy = REPORT_AREA_INFO[area].privacy;
    return (!link || link.sharedAreas.includes(area)) && (!privacy || (
      coversArea(patient.privacyVersion, privacy) && (!link || coversArea(actor.privacyVersion, privacy))
    ));
  });
  if (!areas.length) throw forbidden();
  const { cycle } = await appointments.cycle(patient.id, {}, db);
  if (!cycle) throw new AppError(409, 'REPORT_NO_CYCLE', 'Ainda não há um ciclo de consulta para gerar o PDF.');
  const period: ReportPeriod = {
    from: cycle.from, to: cycle.to, sessionDate: cycle.session?.date ?? null,
    sessionTime: cycle.session?.time ?? null, truncated: cycle.truncated,
  };
  // A revisão só confirma o período e as áreas que foram oferecidos. Não substitui autorização.
  const revision = createHash('sha256').update(JSON.stringify([actor.id, patient.id, link?.id, period, areas])).digest('hex');
  return { period, revision, areas, patientName: patient.name.trim().split(/\s+/)[0] || 'Paciente' };
}

export async function getCycleReportOptions(audience: Audience) {
  const context = await prisma.$transaction((db) => readContext(db, audience), { isolationLevel: 'RepeatableRead' });
  return { period: context.period, revision: context.revision, areas: context.areas.map((id) => ({ id, label: REPORT_AREA_INFO[id].label })) };
}

export async function generateCycleReport(audience: Audience, query: ReportQuery) {
  // PDFKit pagina em memória. Limita a simultaneidade independentemente do usuário.
  if (reportsInProgress >= 2) throw new AppError(429, 'REPORT_BUSY', 'Há outros PDFs sendo gerados agora. Tente novamente daqui a pouco.');
  reportsInProgress += 1;
  try {
    return await buildCycleReport(audience, query);
  } finally {
    reportsInProgress -= 1;
  }
}

async function buildCycleReport(audience: Audience, query: ReportQuery) {
  const data = await prisma.$transaction(async (db) => {
    const context = await readContext(db, audience);
    if (query.areas.some((area) => !context.areas.includes(area))) throw forbidden();
    if (context.revision !== query.revision) throw changed();
    const selected = context.areas.filter((area) => query.areas.includes(area));
    const records = await collectReportRecords(db, audience.patientId, selected, context.period.from, context.period.to);
    return { ...context, records };
  }, { isolationLevel: 'RepeatableRead', timeout: 30_000 });
  if (!data.records.length) throw new AppError(409, 'REPORT_EMPTY', 'Não há registros nas áreas escolhidas neste ciclo.');
  let pdf: Buffer;
  try {
    pdf = await renderCycleReport(data.period, data.patientName, data.records);
  } catch (error) {
    if (error instanceof AppError && error.code === 'REPORT_TOO_LARGE') throw error;
    // Erros de bibliotecas de PDF podem carregar parte do documento. Nunca repassá-los aos logs.
    throw new AppError(500, 'REPORT_GENERATION_FAILED', 'Não foi possível gerar o PDF. Tente novamente.');
  }
  // Se o vínculo, a permissão ou a agenda mudou enquanto o PDF era montado, descarte o arquivo.
  const latest = await prisma.$transaction((db) => readContext(db, audience), { isolationLevel: 'RepeatableRead' });
  if (query.areas.some((area) => !latest.areas.includes(area))) throw forbidden();
  if (latest.revision !== data.revision) throw changed();
  return pdf;
}
