import { addDays, daysBetween, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import { coversArea } from '../auth/privacy.js';
import {
  existingSourceKeys as existingRecordSourceKeys,
  loadPeriodRecords,
  type PeriodRecord,
} from '../ai-synthesis/ai-synthesis.records.js';
import {
  JOURNEY_AREA_PRIVACY,
  JOURNEY_AREAS,
  JOURNEY_MAX_FIELD_CHARS,
  JOURNEY_MAX_PAYLOAD_CHARS,
  JOURNEY_MAX_RECORDS_SENT,
  JOURNEY_RECENT_WINDOW_DAYS,
  type JourneyRecordArea,
} from './ai-journey.config.js';
import type { JourneySourceRef, MonthlyMetricPoint } from './ai-journey.schema.js';

// Carrega o histórico completo do paciente (7 áreas + "Sobre mim"), calcula a série mensal no
// servidor e seleciona uma amostra balanceada de registros para o envio à IA (DEC-173).

export type JourneyAboutMe = {
  id: string;
  aboutMe: string | null;
  goals: string | null;
  habits: string | null;
  text: string;
};

export type JourneyDataset = {
  records: PeriodRecord[];
  aboutMe: JourneyAboutMe | null;
  areas: JourneyRecordArea[];
  periodFrom: string | null;
  periodTo: string | null;
  spanDays: number;
  months: number;
  monthlyMetrics: MonthlyMetricPoint[];
};

const HISTORY_START = '2000-01-01';

export function journeyAreasFor(privacyVersion: string | null): JourneyRecordArea[] {
  return JOURNEY_AREAS.filter((area) => {
    const privacy = JOURNEY_AREA_PRIVACY[area];
    return privacy === null || coversArea(privacyVersion, privacy);
  });
}

function round1(sum: number, count: number): number | null {
  return count > 0 ? Math.round((sum / count) * 10) / 10 : null;
}

function roundInt(sum: number, count: number): number | null {
  return count > 0 ? Math.round(sum / count) : null;
}

export function computeMonthlyMetrics(records: PeriodRecord[]): MonthlyMetricPoint[] {
  type Acc = {
    records: number;
    moodSum: number;
    moodCount: number;
    sleepQSum: number;
    sleepQCount: number;
    sleepMinSum: number;
    sleepMinCount: number;
    completedActivities: number;
    evaluatedActions: number;
    dropSum: number;
    dropCount: number;
  };
  const byMonth = new Map<string, Acc>();

  for (const r of records) {
    const month = r.date.slice(0, 7);
    let acc = byMonth.get(month);
    if (!acc) {
      acc = {
        records: 0,
        moodSum: 0,
        moodCount: 0,
        sleepQSum: 0,
        sleepQCount: 0,
        sleepMinSum: 0,
        sleepMinCount: 0,
        completedActivities: 0,
        evaluatedActions: 0,
        dropSum: 0,
        dropCount: 0,
      };
      byMonth.set(month, acc);
    }
    acc.records++;

    if (r.area === 'SLEEP_MOOD') {
      const mood = r.fields.humor;
      if (typeof mood === 'number') {
        acc.moodSum += mood;
        acc.moodCount++;
      }
      const sleepQ = r.fields.qualidadeDoSono;
      if (typeof sleepQ === 'number') {
        acc.sleepQSum += sleepQ;
        acc.sleepQCount++;
      }
      const sleepMin = r.fields.minutosDeSono;
      if (typeof sleepMin === 'number') {
        acc.sleepMinSum += sleepMin;
        acc.sleepMinCount++;
      }
    } else if (r.area === 'ACTIVITIES' && r.fields.estado === 'CONCLUIDA') {
      acc.completedActivities++;
    } else if (r.area === 'ACTIONS' && r.fields.estado === 'AVALIADA') {
      acc.evaluatedActions++;
    } else if (r.area === 'THOUGHT_RECORDS' && r.beforeAfter) {
      const emocoes = r.fields.emocoes as { intensidade?: unknown; intensidadeDepois?: unknown }[] | undefined;
      if (Array.isArray(emocoes)) {
        for (const e of emocoes) {
          if (typeof e.intensidade === 'number' && typeof e.intensidadeDepois === 'number') {
            acc.dropSum += e.intensidade - e.intensidadeDepois;
            acc.dropCount++;
          }
        }
      }
    }
  }

  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, acc]) => ({
      month,
      records: acc.records,
      avgMood: round1(acc.moodSum, acc.moodCount),
      avgSleepQuality: round1(acc.sleepQSum, acc.sleepQCount),
      avgSleepMinutes: roundInt(acc.sleepMinSum, acc.sleepMinCount),
      completedActivities: acc.completedActivities,
      evaluatedActions: acc.evaluatedActions,
      avgEmotionDrop: round1(acc.dropSum, acc.dropCount),
    }));
}

async function loadAboutMe(userId: string, privacyVersion: string | null): Promise<JourneyAboutMe | null> {
  if (!coversArea(privacyVersion, 'aboutMe')) return null;
  const row = await prisma.patientAbout.findUnique({ where: { userId } });
  if (!row) return null;
  const text = [row.aboutMe, row.goals, row.habits].filter((v): v is string => Boolean(v)).join('\n');
  if (!text) return null;
  return {
    id: row.id,
    aboutMe: row.aboutMe,
    goals: row.goals,
    habits: row.habits,
    text,
  };
}

export async function loadJourneyDataset(
  userId: string,
  privacyVersion: string | null,
  now: Date = new Date(),
): Promise<JourneyDataset> {
  const today = todayInAppZone(now);
  const allowedAreas = journeyAreasFor(privacyVersion);
  const [records, aboutMe] = await Promise.all([
    loadPeriodRecords(userId, allowedAreas, { from: HISTORY_START, to: today }),
    loadAboutMe(userId, privacyVersion),
  ]);

  if (records.length === 0) {
    return {
      records: [],
      aboutMe,
      areas: [],
      periodFrom: null,
      periodTo: null,
      spanDays: 0,
      months: 0,
      monthlyMetrics: [],
    };
  }

  const periodFrom = records[0]!.date;
  const periodTo = records[records.length - 1]!.date;
  const spanDays = daysBetween(periodFrom, periodTo) + 1;
  const areas = [...new Set(records.map((r) => r.area))];
  const monthlyMetrics = computeMonthlyMetrics(records);

  return {
    records,
    aboutMe,
    areas,
    periodFrom,
    periodTo,
    spanDays,
    months: monthlyMetrics.length,
    monthlyMetrics,
  };
}

function truncateValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.length > JOURNEY_MAX_FIELD_CHARS ? `${value.slice(0, JOURNEY_MAX_FIELD_CHARS - 1)}…` : value;
  }
  if (Array.isArray(value)) return value.map(truncateValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, truncateValue(v)]));
  }
  return value;
}

export function truncateAboutMe(aboutMe: JourneyAboutMe | null): JourneyAboutMe | null {
  if (!aboutMe) return null;
  return {
    ...aboutMe,
    aboutMe: aboutMe.aboutMe ? (truncateValue(aboutMe.aboutMe) as string) : null,
    goals: aboutMe.goals ? (truncateValue(aboutMe.goals) as string) : null,
    habits: aboutMe.habits ? (truncateValue(aboutMe.habits) as string) : null,
  };
}

// Seleciona uma amostra balanceada: prioriza as últimas 8 semanas e distribui o restante do limite
// uniformemente ao longo dos meses anteriores, mantendo a ordem cronológica e o teto de caracteres.
export function selectJourneyRecords(records: PeriodRecord[], periodTo: string): PeriodRecord[] {
  const truncated = records.map((r) => ({
    ...r,
    fields: truncateValue(r.fields) as Record<string, unknown>,
  }));

  let picked: PeriodRecord[];
  if (truncated.length <= JOURNEY_MAX_RECORDS_SENT) {
    picked = truncated;
  } else {
    const recentCutoff = addDays(periodTo, -(JOURNEY_RECENT_WINDOW_DAYS - 1));
    const recent = truncated.filter((r) => r.date >= recentCutoff);
    const older = truncated.filter((r) => r.date < recentCutoff);

    const recentBudget = Math.min(recent.length, Math.floor(JOURNEY_MAX_RECORDS_SENT * 0.55));
    const keptRecent = recent.slice(-recentBudget);
    const olderBudget = JOURNEY_MAX_RECORDS_SENT - keptRecent.length;

    let keptOlder: PeriodRecord[] = [];
    if (older.length <= olderBudget) {
      keptOlder = older;
    } else if (olderBudget > 0) {
      const step = older.length / olderBudget;
      for (let i = 0; i < olderBudget; i++) {
        keptOlder.push(older[Math.floor(i * step)]!);
      }
    }
    picked = [...keptOlder, ...keptRecent];
  }

  // Garante o teto de caracteres descartando do meio mais antigo para preservar início e fim da jornada.
  let totalChars = picked.reduce((sum, r) => sum + JSON.stringify(r.fields).length, 0);
  while (totalChars > JOURNEY_MAX_PAYLOAD_CHARS && picked.length > 2) {
    const removeIdx = Math.floor(picked.length / 3);
    totalChars -= JSON.stringify(picked[removeIdx]!.fields).length;
    picked.splice(removeIdx, 1);
  }
  return picked;
}

export const journeySourceKey = (ref: { area: JourneySourceRef['area']; id: string }) => `${ref.area}:${ref.id}`;

export async function existingJourneySourceKeys(userId: string, refs: JourneySourceRef[]): Promise<Set<string>> {
  const recordRefs = refs.filter(
    (ref): ref is { area: JourneyRecordArea; id: string; date: string | null } => ref.area !== 'ABOUT_ME',
  );
  const needsAboutMe = refs.some((ref) => ref.area === 'ABOUT_ME');

  const [existingRecords, aboutRow] = await Promise.all([
    existingRecordSourceKeys(userId, recordRefs),
    needsAboutMe ? prisma.patientAbout.findUnique({ where: { userId }, select: { id: true } }) : null,
  ]);

  if (aboutRow) {
    existingRecords.add(journeySourceKey({ area: 'ABOUT_ME', id: aboutRow.id }));
  }
  return existingRecords;
}
