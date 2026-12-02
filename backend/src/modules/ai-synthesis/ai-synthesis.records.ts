import { dateOnlyToDate, dateToDateOnly, dateToTimeOnly, daysBetween, startOfDayInAppZone, todayInAppZone, addDays } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { sleepMinutes } from '../daily-check-ins/daily-check-ins.service.js';
import { MAX_FIELD_CHARS, MAX_PAYLOAD_CHARS, MAX_RECORDS_SENT, type SynthesisArea } from './ai-synthesis.config.js';

// Os registros do período que podem ir para a síntese (DEC-152). Cada um leva os campos que a IA
// lê, já com nomes em português, e nunca o nome, o e-mail nem os identificadores. O id e a data ficam
// só no servidor, para ligar os códigos curtos (r1, r2…) aos registros e conferir os mínimos.
export type PeriodRecord = {
  area: SynthesisArea;
  id: string;
  date: string;
  // RPD com a intensidade antes e depois da explicação alternativa.
  beforeAfter: boolean;
  fields: Record<string, unknown>;
  // Todo o texto livre do registro, só para a busca de temas delicados no próprio servidor.
  text: string;
};

const EMOTION_LABELS: Record<string, string> = {
  TRISTEZA: 'tristeza',
  ANSIEDADE: 'ansiedade',
  MEDO: 'medo',
  RAIVA: 'raiva',
  CULPA: 'culpa',
  VERGONHA: 'vergonha',
  FRUSTRACAO: 'frustração',
  SOLIDAO: 'solidão',
  ALEGRIA: 'alegria',
  ALIVIO: 'alívio',
};

function joinText(...values: (string | null | undefined)[]): string {
  return values.filter((value): value is string => Boolean(value)).join('\n');
}

type Range = { from: string; to: string };

function dateRange({ from, to }: Range) {
  return { gte: dateOnlyToDate(from), lte: dateOnlyToDate(to) };
}

async function thoughtRecords(userId: string, range: Range): Promise<PeriodRecord[]> {
  const rows = await prisma.thoughtRecord.findMany({
    where: { userId, situationDate: dateRange(range) },
    include: { emotions: true },
  });
  return rows.map((r) => {
    const emotions = r.emotions.map((e) => ({
      emocao: e.emotion === 'OUTRA' ? (e.otherLabel ?? 'outra') : EMOTION_LABELS[e.emotion],
      intensidade: e.intensity,
      intensidadeDepois: e.intensityAfter,
    }));
    return {
      area: 'THOUGHT_RECORDS',
      id: r.id,
      date: dateToDateOnly(r.situationDate),
      beforeAfter: Boolean(r.alternativeExplanation) && r.emotions.some((e) => e.intensityAfter !== null),
      fields: {
        situacao: r.situation,
        pensamentoAutomatico: r.automaticThought,
        crencaNoPensamento: r.beliefLevel,
        emocoes: emotions,
        comportamento: r.behavior,
        consequencia: r.consequence,
        explicacaoAlternativa: r.alternativeExplanation,
      },
      text: joinText(r.situation, r.automaticThought, r.behavior, r.consequence, r.alternativeExplanation),
    };
  });
}

async function tensionEpisodes(userId: string, range: Range): Promise<PeriodRecord[]> {
  const rows = await prisma.tensionEpisode.findMany({ where: { userId, episodeDate: dateRange(range) } });
  return rows.map((r) => ({
    area: 'TENSION_EPISODES',
    id: r.id,
    date: dateToDateOnly(r.episodeDate),
    beforeAfter: false,
    fields: {
      situacao: r.situation,
      nivelDeTensao: r.tensionLevel,
      vontadeDeVocalizar: r.vocalizeUrge,
      comportamento: r.behavior,
      consequencia: r.consequence,
    },
    text: joinText(r.situation, r.behavior, r.consequence),
  }));
}

async function actions(userId: string, range: Range): Promise<PeriodRecord[]> {
  const rows = await prisma.behavioralAction.findMany({ where: { userId, actionDate: dateRange(range) } });
  return rows.map((r) => ({
    area: 'ACTIONS',
    id: r.id,
    date: dateToDateOnly(r.actionDate),
    beforeAfter: false,
    fields: {
      acao: r.name,
      categoria: r.category,
      estado: r.status,
      expectativa: r.expectation,
      prazer: r.pleasure,
      realizacao: r.achievement,
      observacao: r.observation,
    },
    text: joinText(r.name, r.observation),
  }));
}

async function activities(userId: string, range: Range): Promise<PeriodRecord[]> {
  const rows = await prisma.activity.findMany({ where: { userId, activityDate: dateRange(range) } });
  return rows.map((r) => ({
    area: 'ACTIVITIES',
    id: r.id,
    date: dateToDateOnly(r.activityDate),
    beforeAfter: false,
    fields: {
      atividade: r.name,
      estado: r.status,
      vontadeAntes: r.wantBefore,
      prazer: r.pleasure,
      realizacao: r.achievement,
      observacao: r.observation,
    },
    text: joinText(r.name, r.observation),
  }));
}

async function planEntries(userId: string, range: Range): Promise<PeriodRecord[]> {
  const rows = await prisma.planEntry.findMany({
    where: { userId, entryDate: dateRange(range) },
    include: { plan: { select: { title: true } } },
  });
  return rows.map((r) => ({
    area: 'PLANS',
    id: r.id,
    date: dateToDateOnly(r.entryDate),
    beforeAfter: false,
    fields: {
      plano: r.plan.title,
      respostas: r.questions.map((pergunta, i) => ({ pergunta, resposta: r.answers[i] ?? null })),
    },
    text: joinText(r.plan.title, ...r.answers),
  }));
}

// A tarefa conta no dia da resposta; sem resposta, no dia em que foi criada.
async function tasks(userId: string, range: Range): Promise<PeriodRecord[]> {
  const start = startOfDayInAppZone(range.from);
  const end = startOfDayInAppZone(addDays(range.to, 1));
  const rows = await prisma.homeworkTask.findMany({
    where: {
      userId,
      OR: [
        { respondedAt: { gte: start, lt: end } },
        { respondedAt: null, createdAt: { gte: start, lt: end } },
      ],
    },
  });
  return rows.map((r) => ({
    area: 'TASKS',
    id: r.id,
    date: todayInAppZone(r.respondedAt ?? r.createdAt),
    beforeAfter: false,
    fields: {
      tarefa: r.title,
      descricao: r.description,
      resposta: r.responseStatus,
      textoDaResposta: r.responseText,
    },
    text: joinText(r.title, r.description, r.responseText),
  }));
}

// Sono e humor, sem o remédio do dia: a síntese nunca fala de medicação.
async function sleepMood(userId: string, range: Range): Promise<PeriodRecord[]> {
  const rows = await prisma.dailyCheckIn.findMany({ where: { userId, checkInDate: dateRange(range) } });
  return rows
    .filter((r) => r.sleepQuality !== null || r.mood !== null || r.moodWord || (r.bedTime && r.wakeTime))
    .map((r) => ({
      area: 'SLEEP_MOOD',
      id: r.id,
      date: dateToDateOnly(r.checkInDate),
      beforeAfter: false,
      fields: {
        qualidadeDoSono: r.sleepQuality,
        humor: r.mood,
        palavraDoDia: r.moodWord,
        minutosDeSono: r.bedTime && r.wakeTime ? sleepMinutes(dateToTimeOnly(r.bedTime), dateToTimeOnly(r.wakeTime)) : null,
      },
      text: joinText(r.moodWord),
    }));
}

const LOADERS: Record<SynthesisArea, (userId: string, range: Range) => Promise<PeriodRecord[]>> = {
  THOUGHT_RECORDS: thoughtRecords,
  TENSION_EPISODES: tensionEpisodes,
  ACTIONS: actions,
  ACTIVITIES: activities,
  PLANS: planEntries,
  TASKS: tasks,
  SLEEP_MOOD: sleepMood,
};

// Em ordem de data (e de área, no mesmo dia), para os códigos seguirem o tempo.
export async function loadPeriodRecords(userId: string, areas: SynthesisArea[], range: Range): Promise<PeriodRecord[]> {
  const lists = await Promise.all(areas.map((area) => LOADERS[area](userId, range)));
  return lists
    .flat()
    .filter((r) => r.date >= range.from && r.date <= range.to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.area.localeCompare(b.area) || a.id.localeCompare(b.id));
}

// Quais dos registros citados numa síntese guardada ainda existem, só entre os do paciente. O item
// que cita um registro apagado some na leitura (DEC-152).
type ExistingFinder = (userId: string, ids: string[]) => Promise<{ id: string }[]>;
const EXISTING: Record<SynthesisArea, ExistingFinder> = {
  THOUGHT_RECORDS: (userId, ids) => prisma.thoughtRecord.findMany({ where: { userId, id: { in: ids } }, select: { id: true } }),
  TENSION_EPISODES: (userId, ids) =>
    prisma.tensionEpisode.findMany({ where: { userId, id: { in: ids } }, select: { id: true } }),
  ACTIONS: (userId, ids) => prisma.behavioralAction.findMany({ where: { userId, id: { in: ids } }, select: { id: true } }),
  ACTIVITIES: (userId, ids) => prisma.activity.findMany({ where: { userId, id: { in: ids } }, select: { id: true } }),
  PLANS: (userId, ids) => prisma.planEntry.findMany({ where: { userId, id: { in: ids } }, select: { id: true } }),
  TASKS: (userId, ids) => prisma.homeworkTask.findMany({ where: { userId, id: { in: ids } }, select: { id: true } }),
  SLEEP_MOOD: (userId, ids) => prisma.dailyCheckIn.findMany({ where: { userId, id: { in: ids } }, select: { id: true } }),
};

export const sourceKey = (ref: { area: SynthesisArea; id: string }) => `${ref.area}:${ref.id}`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export async function existingSourceKeys(userId: string, refs: { area: SynthesisArea; id: string }[]): Promise<Set<string>> {
  const idsByArea = new Map<SynthesisArea, Set<string>>();
  for (const ref of refs) {
    // Uma fonte fora do formato conta como inexistente (o item sai), em vez de quebrar a leitura.
    if (!Object.hasOwn(EXISTING, ref.area) || typeof ref.id !== 'string' || !UUID.test(ref.id)) continue;
    idsByArea.set(ref.area, (idsByArea.get(ref.area) ?? new Set()).add(ref.id));
  }
  const found = await Promise.all(
    [...idsByArea].map(async ([area, ids]) => (await EXISTING[area](userId, [...ids])).map((row) => sourceKey({ area, id: row.id }))),
  );
  return new Set(found.flat());
}

// Os dias de Sono e humor que ainda existem, para a série dia a dia dos números (um registro por dia).
export async function existingCheckInDates(userId: string, dates: string[]): Promise<Set<string>> {
  const valid = [...new Set(dates.filter((date) => typeof date === 'string' && DATE_ONLY.test(date)))];
  if (valid.length === 0) return new Set();
  const rows = await prisma.dailyCheckIn.findMany({
    where: { userId, checkInDate: { in: valid.map(dateOnlyToDate) } },
    select: { checkInDate: true },
  });
  return new Set(rows.map((row) => dateToDateOnly(row.checkInDate)));
}

// Semana do período, contada a partir do fim: 0 é a última semana (os 7 dias até "to").
export function weekIndex(date: string, to: string): number {
  return Math.floor(daysBetween(date, to) / 7);
}

function clip(value: unknown): unknown {
  if (typeof value === 'string') return value.length > MAX_FIELD_CHARS ? `${value.slice(0, MAX_FIELD_CHARS)}…` : value;
  if (Array.isArray(value)) return value.map(clip);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clip(v)]));
  return value;
}

// O que cabe no envio: cada texto cortado e, acima dos limites, só os registros mais recentes.
export function fitForProvider(records: PeriodRecord[]): PeriodRecord[] {
  const clipped = records.map((r) => ({ ...r, fields: clip(r.fields) as Record<string, unknown> }));
  const kept = clipped.slice(-MAX_RECORDS_SENT);
  let size = kept.reduce((sum, r) => sum + JSON.stringify(r.fields).length, 0);
  while (kept.length && size > MAX_PAYLOAD_CHARS) size -= JSON.stringify(kept.shift()!.fields).length;
  return kept;
}
