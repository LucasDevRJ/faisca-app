import { env } from '../../config/env.js';
import { Prisma, type SharedArea } from '../../generated/prisma/client.js';
import { addDays, dateOnlyToDate, dateToDateOnly, daysBetween, nowTimeInAppZone, todayInAppZone } from '../../lib/dates.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { loadAgenda } from '../appointments/appointments.service.js';
import { scheduledSessionsFrom, sessionsBetween } from '../appointments/sessions.js';
import { coversArea } from '../auth/privacy.js';
import { createSummaryService, SUMMARY_AREAS, type SummaryArea } from '../summary/summary.service.js';
import {
  MIN_AREAS,
  MIN_DAYS_BETWEEN,
  MIN_RECORDS,
  MIN_SPAN_DAYS,
  MIN_WEEKS_WITH_RECORDS,
  PROMPT_VERSION,
  RUN_FROM_TIME,
  STALE_GENERATING_MS,
  WINDOW_DAYS,
  type SynthesisArea,
} from './ai-synthesis.config.js';
import { createOpenAiSynthesisProvider, type SynthesisProvider } from './ai-synthesis.provider.js';
import { fitForProvider, loadPeriodRecords, weekIndex, type PeriodRecord } from './ai-synthesis.records.js';
import type { SynthesisBase } from './ai-synthesis.schema.js';
import { pruneLinkSyntheses, synthesisAreasFor } from './ai-synthesis.service.js';
import { validateSynthesis } from './ai-synthesis.validate.js';

// O job da síntese (DEC-152). Roda de madrugada e, para cada vínculo com psicóloga, consentimento do
// paciente e o aceite das duas pessoas, gera a síntese das 8 semanas até ontem:
// - na véspera de cada consulta da agenda do paciente (a agenda é dele, DEC-030);
// - sem consulta futura na agenda, toda segunda;
// - uma única nova tentativa no dia seguinte a uma falha do provedor.
// A reserva é atômica (vínculo + fim do período, único): rodar de novo no mesmo dia não duplica. Os
// logs levam só identificadores, estado, contagens, tokens e tempo (regra 7).

type Period = { from: string; to: string };
type EligibleLink = {
  id: string;
  patientId: string;
  sharedAreas: SharedArea[];
  patientPrivacyVersion: string | null;
  therapistPrivacyVersion: string | null;
};

const ELIGIBLE = { revokedAt: null, kind: 'PSICOLOGIA', aiSynthesisConsentAt: { not: null } } as const;
const LINK_SELECT = {
  id: true,
  patientId: true,
  sharedAreas: true,
  patient: { select: { privacyVersion: true } },
  therapist: { select: { privacyVersion: true } },
} as const;

type LinkRow = Prisma.TherapistLinkGetPayload<{ select: typeof LINK_SELECT }>;

function toEligible(l: LinkRow): EligibleLink | null {
  if (!coversArea(l.patient.privacyVersion, 'aiSynthesis') || !coversArea(l.therapist.privacyVersion, 'aiSynthesis')) {
    return null;
  }
  return {
    id: l.id,
    patientId: l.patientId,
    sharedAreas: l.sharedAreas,
    patientPrivacyVersion: l.patient.privacyVersion,
    therapistPrivacyVersion: l.therapist.privacyVersion,
  };
}

// O vínculo como está agora, só se ainda pode ter síntese.
async function currentLink(db: Prisma.TransactionClient | typeof prisma, linkId: string): Promise<EligibleLink | null> {
  const row = await db.therapistLink.findFirst({ where: { id: linkId, ...ELIGIBLE }, select: LINK_SELECT });
  return row ? toEligible(row) : null;
}

function computeBase(records: PeriodRecord[], period: Period): SynthesisBase & { ok: boolean } {
  const areas = [...new Set(records.map((r) => r.area))];
  const weeks = new Set(records.map((r) => weekIndex(r.date, period.to))).size;
  const span = records.length ? daysBetween(records[0]!.date, period.to) + 1 : 0;
  const ok =
    records.length >= MIN_RECORDS && areas.length >= MIN_AREAS && weeks >= MIN_WEEKS_WITH_RECORDS && span >= MIN_SPAN_DAYS;
  return { from: period.from, to: period.to, records: records.length, weeks, areas, ok };
}

export type AiSynthesisJobOptions = { provider: SynthesisProvider; monthlyLimit: number };

export function createAiSynthesisJob({ provider, monthlyLimit }: AiSynthesisJobOptions) {
  const summary = createSummaryService();

  // O teto mensal: reserva uma chamada antes de chamar o provedor.
  async function reserveCall(month: string): Promise<boolean> {
    await prisma.aiSynthesisUsage.upsert({ where: { month }, create: { month }, update: {} });
    const { count } = await prisma.aiSynthesisUsage.updateMany({
      where: { month, calls: { lt: monthlyLimit } },
      data: { calls: { increment: 1 } },
    });
    return count === 1;
  }

  // Grava o resultado com o vínculo travado (FOR UPDATE) e conferido de novo: ativo, com psicóloga,
  // consentimento, os dois aceites e todas as áreas usadas ainda liberadas. Se algo mudou durante a
  // geração, a síntese é apagada e nada é gravado. Revogar, desligar ou tirar uma área espera a trava e
  // depois apaga as sínteses do vínculo, então nenhuma sobra com dado que a psicóloga não pode mais ver.
  async function finish(
    id: string,
    linkId: string,
    areas: readonly SynthesisArea[],
    data: Prisma.AiSynthesisUpdateManyMutationInput,
  ): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "TherapistLink" WHERE "id" = ${linkId}::uuid FOR UPDATE`;
      const current = await currentLink(tx, linkId);
      const allowed = current
        ? synthesisAreasFor(current.sharedAreas, current.patientPrivacyVersion, current.therapistPrivacyVersion)
        : [];
      if (!current || !areas.every((area) => allowed.includes(area))) {
        await tx.aiSynthesis.deleteMany({ where: { id } });
        return false;
      }
      const { count } = await tx.aiSynthesis.updateMany({ where: { id, status: 'GERANDO' }, data });
      return count === 1;
    });
  }

  async function generate(id: string, link: EligibleLink, period: Period, today: string): Promise<string> {
    const started = Date.now();
    const areas = synthesisAreasFor(link.sharedAreas, link.patientPrivacyVersion, link.therapistPrivacyVersion);
    const save = (data: Prisma.AiSynthesisUpdateManyMutationInput) => finish(id, link.id, areas, data);
    const records = fitForProvider(await loadPeriodRecords(link.patientId, areas, period));
    const { ok, ...base } = computeBase(records, period);
    const baseJson = base as unknown as Prisma.InputJsonValue;
    if (!ok) {
      return (await save({ status: 'BASE_INSUFICIENTE', base: baseJson, generatedAt: new Date() })) ? 'BASE_INSUFICIENTE' : 'DESCARTADA';
    }
    const summaryAreas: SummaryArea[] = SUMMARY_AREAS.filter((area) => (areas as readonly string[]).includes(area));
    const metrics = (await summary.periodSummary(link.patientId, period, summaryAreas)) as unknown as Prisma.InputJsonValue;
    if (!(await reserveCall(today.slice(0, 7)))) {
      logger.warn({ synthesisId: id }, 'Síntese com IA: teto mensal de chamadas atingido');
      return (await save({ status: 'FALHOU', base: baseJson, metrics })) ? 'FALHOU' : 'DESCARTADA';
    }
    try {
      const result = await provider({ records, from: period.from, to: period.to });
      const checked = validateSynthesis(result.raw, records, period.to);
      const common = {
        base: baseJson,
        metrics,
        model: result.model,
        promptVersion: PROMPT_VERSION,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        generatedAt: new Date(),
      };
      const found = checked.hasFindings ? 'PRONTA' : 'BASE_INSUFICIENTE';
      const saved = await save({
        ...common,
        status: found,
        ...(found === 'PRONTA' && { content: checked.content as unknown as Prisma.InputJsonValue }),
      });
      // DESCARTADA: o vínculo mudou durante a geração e nada foi gravado.
      const status = saved ? found : 'DESCARTADA';
      logger.info(
        {
          synthesisId: id,
          status,
          approved: checked.approved,
          rejected: checked.rejected,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          durationMs: Date.now() - started,
        },
        'Síntese com IA gerada',
      );
      return status;
    } catch (err) {
      // Só o tipo do erro: a resposta do provedor pode conter o texto enviado.
      logger.error({ synthesisId: id, errorName: err instanceof Error ? err.name : 'unknown' }, 'Síntese com IA falhou');
      return (await save({ status: 'FALHOU', base: baseJson, metrics })) ? 'FALHOU' : 'DESCARTADA';
    }
  }

  async function eligibleLinks(): Promise<EligibleLink[]> {
    // Ordem estável, sem prioridade para quem gasta mais.
    const links = await prisma.therapistLink.findMany({ where: ELIGIBLE, select: LINK_SELECT, orderBy: { id: 'asc' } });
    return links.map(toEligible).filter((l): l is EligibleLink => l !== null);
  }

  // Véspera de consulta, ou segunda sem nenhuma consulta futura na agenda. Sem a agenda liberada para
  // esta psicóloga (DEC-097), toda segunda, para a data da síntese não revelar quando há consulta.
  async function dueToday(link: EligibleLink, today: string): Promise<boolean> {
    const monday = dateOnlyToDate(today).getUTCDay() === 1;
    if (!link.sharedAreas.includes('APPOINTMENTS')) return monday;
    const agenda = await loadAgenda(prisma, link.patientId);
    const tomorrow = addDays(today, 1);
    if (sessionsBetween(agenda, tomorrow, tomorrow).some((s) => s.status === 'AGENDADA')) return true;
    return monday && scheduledSessionsFrom(agenda, tomorrow, today).length === 0;
  }

  async function runDue(now: Date = new Date()): Promise<Record<string, number>> {
    const counts: Record<string, number> = {};
    if (nowTimeInAppZone(now) < RUN_FROM_TIME) return counts;
    const today = todayInAppZone(now);
    const to = addDays(today, -1);
    const period = { from: addDays(to, -(WINDOW_DAYS - 1)), to };
    const tally = (status: string) => (counts[status] = (counts[status] ?? 0) + 1);

    // A API reiniciou no meio de uma geração: vira falha, e a nova tentativa vem no dia seguinte.
    await prisma.aiSynthesis.updateMany({
      where: { status: 'GERANDO', updatedAt: { lt: new Date(now.getTime() - STALE_GENERATING_MS) } },
      data: { status: 'FALHOU' },
    });

    for (const link of await eligibleLinks()) {
      // A única nova tentativa: a falha de ontem, no mesmo período daquela vez.
      const failed = await prisma.aiSynthesis.findFirst({
        where: { linkId: link.id, status: 'FALHOU', attempts: 1, periodTo: dateOnlyToDate(addDays(to, -1)) },
      });
      if (failed) {
        const { count } = await prisma.aiSynthesis.updateMany({
          where: { id: failed.id, status: 'FALHOU', attempts: 1 },
          data: { status: 'GERANDO', attempts: 2 },
        });
        const fresh = count === 1 ? await currentLink(prisma, link.id) : null;
        if (count === 1 && !fresh) await prisma.aiSynthesis.deleteMany({ where: { id: failed.id } });
        if (fresh) {
          const retryPeriod = { from: addDays(dateToDateOnly(failed.periodTo), -(WINDOW_DAYS - 1)), to: dateToDateOnly(failed.periodTo) };
          tally(await generate(failed.id, fresh, retryPeriod, today));
          await pruneLinkSyntheses(prisma, link.id);
        }
      }
      // No máximo uma síntese nova a cada MIN_DAYS_BETWEEN dias (6) por vínculo.
      const recent = await prisma.aiSynthesis.count({
        where: { linkId: link.id, periodTo: { gte: dateOnlyToDate(addDays(to, -(MIN_DAYS_BETWEEN - 1))) } },
      });
      if (recent > 0) continue;
      if (!(await dueToday(link, today))) continue;
      let id: string;
      try {
        ({ id } = await prisma.aiSynthesis.create({
          data: { linkId: link.id, periodFrom: dateOnlyToDate(period.from), periodTo: dateOnlyToDate(period.to) },
          select: { id: true },
        }));
      } catch (err) {
        // Já processado hoje (outra execução ou outra instância).
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') continue;
        throw err;
      }
      // Relido depois da reserva: o que vale é o vínculo de agora, e não o do começo da execução.
      const fresh = await currentLink(prisma, link.id);
      if (!fresh) {
        await prisma.aiSynthesis.deleteMany({ where: { id } });
        continue;
      }
      tally(await generate(id, fresh, period, today));
      await pruneLinkSyntheses(prisma, link.id);
    }
    if (Object.keys(counts).length) logger.info({ counts }, 'Síntese com IA: execução do dia');
    return counts;
  }

  return { runDue };
}

export type AiSynthesisJob = ReturnType<typeof createAiSynthesisJob>;

// Só com tudo configurado: funcionalidade ligada, retenção confirmada, chave e modelo.
export function configuredAiSynthesisJob(): AiSynthesisJob | undefined {
  const key = env.AI_SYNTHESIS_OPENAI_API_KEY;
  if (
    env.AI_SYNTHESIS_ENABLED !== 'true' ||
    env.AI_SYNTHESIS_RETENTION_CONFIRMED !== 'true' ||
    !key ||
    key.startsWith('CHANGE_ME') ||
    !env.AI_SYNTHESIS_MODEL
  ) {
    return undefined;
  }
  return createAiSynthesisJob({
    provider: createOpenAiSynthesisProvider(key, env.AI_SYNTHESIS_MODEL),
    monthlyLimit: env.AI_SYNTHESIS_MONTHLY_LIMIT,
  });
}

const INTERVAL_MS = 30 * 60 * 1000;

// A cada 30 minutos; cada vínculo é processado uma vez por dia, pela reserva no banco.
export function scheduleAiSynthesisJob(job: AiSynthesisJob | undefined): () => void {
  if (!job) return () => {};
  let running = false;
  const run = () => {
    if (running) return;
    running = true;
    job
      .runDue()
      .catch((err: unknown) => {
        logger.error({ errorName: err instanceof Error ? err.name : 'unknown' }, 'Falha na execução do job da síntese com IA');
      })
      .finally(() => {
        running = false;
      });
  };
  run();
  const timer = setInterval(run, INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
