import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../errors/app-error.js';
import { addDays, dateOnlyToDate, dateToDateOnly, dateToTimeOnly, startOfDayInAppZone, todayInAppZone } from '../../lib/dates.js';
import { sleepMinutes } from '../daily-check-ins/daily-check-ins.service.js';
import { hasBoxContent } from '../record-links/record-access.js';
import { linkedRecordTypeSchema, type LinkedRecordType } from '../record-links/record-links.schema.js';
import type { ReportArea } from './cycle-report.schema.js';

export type ReportRecord = {
  key: string;
  area: ReportArea;
  date: string;
  title: string;
  status?: string;
  fields: [string, string][];
  related: string[];
};

const activityStatus = { PLANEJADA: 'Planejada', PENDENTE: 'Pendente', CONCLUIDA: 'Feita', NAO_REALIZADA: 'Não realizada' };
const actionStatus = { PLANEJADA: 'Planejada', AVALIADA: 'Feita', NAO_REALIZADA: 'Não realizada' };
const actionCategory = { PRAZER: 'Prazer', CONEXAO: 'Conexão', REALIZACAO: 'Realização' };
const taskStatus = { RESPONDIDA: 'Respondida', NAO_CONSEGUI: 'Não consegui fazer', NAO_FAZ_SENTIDO: 'Não faz sentido para mim agora' };
const medicationTaken = { TOMOU: 'Sim', ESQUECEU_ALGUM: 'Esqueci algum', NAO_TOMOU: 'Hoje não' };
const medicationChange = { COMECOU: 'Começou', MUDOU_DOSE: 'Mudou a dose', PAROU: 'Parou' };
const emotionLabels = {
  TRISTEZA: 'Tristeza', ANSIEDADE: 'Ansiedade', MEDO: 'Medo', RAIVA: 'Raiva', CULPA: 'Culpa', VERGONHA: 'Vergonha',
  FRUSTRACAO: 'Frustração', SOLIDAO: 'Solidão', ALEGRIA: 'Alegria', ALIVIO: 'Alívio', OUTRA: 'Outra',
};

export function brazilianDate(date: string) {
  return date.split('-').reverse().join('/');
}

function score(value: number | null) { return value === null ? null : `${value}/10`; }
function time(value: Date | null) { return value === null ? null : dateToTimeOnly(value); }

type Page = { take: number; orderBy: { id: 'asc' }; cursor?: { id: string }; skip?: number };
const MAX_RECORDS = 5_000;
const MAX_REPORT_COST = 2_000_000;

function tooLarge() {
  return new AppError(413, 'REPORT_TOO_LARGE', 'Este relatório é muito grande. Selecione menos áreas e tente novamente.');
}

// Limita o que é lido numa única consulta, inclusive quando cada registro tem muitos caracteres.
async function* batches<T extends { id: string }>(load: (page: Page) => Promise<T[]>) {
  let cursor: string | undefined;
  for (;;) {
    const rows = await load({ take: 32, orderBy: { id: 'asc' }, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    for (const row of rows) yield row;
    if (rows.length < 32) break;
    cursor = rows.at(-1)!.id;
  }
}

// Cada consulta seleciona somente os campos textuais da área já autorizada para o relatório.
// Datas DATE são inclusivas; timestamps usam os limites do dia no relógio de São Paulo.
export async function collectReportRecords(db: Prisma.TransactionClient, patientId: string, areas: ReportArea[], from: string, to: string) {
  const dates = { gte: dateOnlyToDate(from), lte: dateOnlyToDate(to) };
  const timestamps = { gte: startOfDayInAppZone(from), lt: startOfDayInAppZone(addDays(to, 1)) };
  const inRange = (date: string) => date >= from && date <= to;
  const records: ReportRecord[] = [];
  let remaining = MAX_REPORT_COST;
  const charge = (size: number) => {
    remaining -= size;
    if (remaining < 0) throw tooLarge();
  };
  function add(area: ReportArea, key: string, date: string, title: string, fields: [string, string | null | undefined][], status?: string) {
    if (records.length >= MAX_RECORDS) throw tooLarge();
    charge(150 + title.length + fields.reduce((sum, [label, value]) => sum + label.length + (value?.length ?? 0) + 30 * (value?.match(/\n/g)?.length ?? 0), 0));
    records.push({ area, key, date, title, status, fields: fields.filter((field): field is [string, string] => field[1] != null && field[1] !== ''), related: [] });
  }

  if (areas.includes('ACTIVITIES')) {
    const rows = batches((page) => db.activity.findMany({ ...page, where: { userId: patientId, activityDate: dates }, select: {
      id: true, activityDate: true, name: true, status: true, wantBefore: true, pleasure: true, achievement: true, observation: true,
    } }));
    for await (const row of rows) add('ACTIVITIES', `ACTIVITY:${row.id}`, dateToDateOnly(row.activityDate), row.name, [
      ['Vontade antes', score(row.wantBefore)], ['Prazer', score(row.pleasure)], ['Realização', score(row.achievement)], ['Comentário', row.observation],
    ], activityStatus[row.status]);
  }
  if (areas.includes('THOUGHT_RECORDS')) {
    const rows = batches((page) => db.thoughtRecord.findMany({ ...page, where: { userId: patientId, situationDate: dates }, select: {
      id: true, situationDate: true, situation: true, automaticThought: true, beliefLevel: true, behavior: true, consequence: true,
      alternativeExplanation: true, emotions: { select: { emotion: true, otherLabel: true, intensity: true, intensityAfter: true } },
    } }));
    for await (const row of rows) add('THOUGHT_RECORDS', `THOUGHT_RECORD:${row.id}`, dateToDateOnly(row.situationDate), 'Registro de pensamento', [
      ['Situação', row.situation], ['Pensamento automático', row.automaticThought], ['Crença', score(row.beliefLevel)],
      ['Emoções', row.emotions.map((item) => `${item.otherLabel ?? emotionLabels[item.emotion]} ${score(item.intensity)}${item.intensityAfter !== null ? ` → ${score(item.intensityAfter)}` : ''}`).join(' · ')],
      ['Comportamento', row.behavior], ['Consequência', row.consequence], ['Explicação alternativa', row.alternativeExplanation],
    ]);
  }
  if (areas.includes('TENSION_EPISODES')) {
    const rows = batches((page) => db.tensionEpisode.findMany({ ...page, where: { userId: patientId, episodeDate: dates }, select: {
      id: true, episodeDate: true, episodeTime: true, situation: true, tensionLevel: true, vocalizeUrge: true, behavior: true, consequence: true,
    } }));
    for await (const row of rows) add('TENSION_EPISODES', `TENSION_EPISODE:${row.id}`, dateToDateOnly(row.episodeDate), 'Episódio de tensão', [
      ['Hora', time(row.episodeTime)], ['Situação', row.situation], ['Tensão', score(row.tensionLevel)], ['Vontade de vocalizar', score(row.vocalizeUrge)],
      ['O que fiz', row.behavior], ['O que aconteceu depois', row.consequence],
    ]);
  }
  if (areas.includes('ACTIONS')) {
    const rows = batches((page) => db.behavioralAction.findMany({ ...page, where: { userId: patientId, actionDate: dates }, select: {
      id: true, actionDate: true, name: true, status: true, category: true, expectation: true, pleasure: true, achievement: true, observation: true,
    } }));
    for await (const row of rows) add('ACTIONS', `ACTION:${row.id}`, dateToDateOnly(row.actionDate), row.name, [
      ['Esperava', score(row.expectation)], ['Prazer', score(row.pleasure)], ['Realização', score(row.achievement)], ['Comentário', row.observation],
    ], `${actionStatus[row.status]} · ${actionCategory[row.category]}`);
  }
  if (areas.includes('PLANS')) {
    const entries = batches((page) => db.planEntry.findMany({ ...page, where: { userId: patientId, entryDate: dates, plan: { userId: patientId } }, select: {
      id: true, entryDate: true, entryTime: true, questions: true, answers: true, plan: { select: { title: true } },
    } }));
    for await (const row of entries) add('PLANS', `PLAN_ENTRY:${row.id}`, dateToDateOnly(row.entryDate), row.plan.title, [
      ['Hora', time(row.entryTime)], ...row.questions.map((question, index): [string, string] => [question, row.answers[index] || 'Sem resposta']),
    ], 'Registro do plano');
    // A criação de um plano no ciclo também é um registro ligável, sem repetir as entradas.
    const plans = batches((page) => db.plan.findMany({ ...page, where: { userId: patientId, createdAt: timestamps }, select: { id: true, title: true, questions: true, createdAt: true } }));
    for await (const plan of plans) add('PLANS', `PLAN:${plan.id}`, todayInAppZone(plan.createdAt), plan.title,
      plan.questions.map((question, index) => [`Pergunta ${index + 1}`, question]), 'Plano criado');
  }
  if (areas.includes('TASKS')) {
    const rows = batches((page) => db.homeworkTask.findMany({ ...page, where: { userId: patientId, OR: [{ createdAt: timestamps }, { respondedAt: timestamps }] }, select: {
      id: true, title: true, description: true, responseStatus: true, responseText: true, createdAt: true, respondedAt: true,
    } }));
    for await (const row of rows) {
      const created = todayInAppZone(row.createdAt);
      const responded = row.respondedAt ? todayInAppZone(row.respondedAt) : null;
      const responseInCycle = responded !== null && inRange(responded);
      add('TASKS', `TASK:${row.id}`, inRange(created) ? created : responded!, row.title ?? 'Tarefa', [
        ['Descrição', row.description], ['Data da resposta', responseInCycle ? brazilianDate(responded) : null],
        ['Resposta', responseInCycle ? row.responseText : null],
      ], responseInCycle && row.responseStatus ? taskStatus[row.responseStatus] : 'Criada');
    }
  }
  if (areas.includes('SLEEP_MOOD')) {
    const rows = batches((page) => db.dailyCheckIn.findMany({ ...page, where: { userId: patientId, checkInDate: dates }, select: {
      id: true, checkInDate: true, bedTime: true, wakeTime: true, sleepQuality: true, mood: true, moodWord: true,
    } }));
    for await (const row of rows) {
      const date = dateToDateOnly(row.checkInDate);
      if (hasBoxContent('SLEEP_MOOD', row)) {
        const bed = time(row.bedTime);
        const wake = time(row.wakeTime);
        const minutes = bed && wake ? sleepMinutes(bed, wake) : null;
        add('SLEEP_MOOD', `SLEEP_MOOD:${row.id}`, date, 'Registro do dia', [
          ['Deitou', bed], ['Acordou', wake], ['Sono', minutes === null ? null : `${Math.floor(minutes / 60)}h ${minutes % 60}min`],
          ['Qualidade do sono', score(row.sleepQuality)], ['Humor', score(row.mood)], ['Palavra ou frase do dia', row.moodWord],
        ]);
      }
    }
  }
  if (areas.includes('MEDICATION')) {
    const rows = await db.dailyCheckIn.findMany({ where: { userId: patientId, checkInDate: dates, medication: { not: null } }, select: { id: true, checkInDate: true, medication: true } });
    for (const row of rows) if (row.medication) add('MEDICATION', `MEDICATION:${row.id}`, dateToDateOnly(row.checkInDate), 'Tomou o remédio como combinado?', [['Resposta', medicationTaken[row.medication]]]);
  }
  if (areas.includes('ABOUT_ME')) {
    const row = await db.patientAbout.findFirst({ where: { userId: patientId, updatedAt: timestamps }, select: {
      id: true, updatedAt: true, aboutMe: true, goals: true, habits: true,
    } });
    if (row) add('ABOUT_ME', `ABOUT_ME:${row.id}`, todayInAppZone(row.updatedAt), 'Sobre mim', [
      ['Sobre mim', row.aboutMe], ['Objetivos', row.goals], ['Hábitos', row.habits],
    ], 'Atualizado');
  }
  if (areas.includes('MEDICATIONS')) {
    const changes = batches((page) => db.medicationChange.findMany({ ...page, where: { changeDate: dates, medication: { userId: patientId } }, select: {
      id: true, changeDate: true, kind: true, dose: true, note: true, medication: { select: { name: true, schedule: true } },
    } }));
    for await (const row of changes) add('MEDICATIONS', `CHANGE:${row.id}`, dateToDateOnly(row.changeDate), row.medication.name, [
      ['Dose', row.dose], ['Horário', row.medication.schedule], ['Observação', row.note],
    ], medicationChange[row.kind]);
    const symptoms = batches((page) => db.symptom.findMany({ ...page, where: { userId: patientId, OR: [{ startedOn: dates }, { endedOn: dates }] }, select: {
      id: true, description: true, startedOn: true, endedOn: true, note: true,
    } }));
    for await (const symptom of symptoms) {
      const start = dateToDateOnly(symptom.startedOn);
      if (inRange(start)) add('MEDICATIONS', `SYMPTOM_START:${symptom.id}`, start, symptom.description, [['Observação', symptom.note]], 'Sintoma iniciado');
      if (symptom.endedOn && inRange(dateToDateOnly(symptom.endedOn))) add('MEDICATIONS', `SYMPTOM_END:${symptom.id}`, dateToDateOnly(symptom.endedOn), symptom.description, [], 'Sintoma passou');
    }
    const checks = batches((page) => db.symptomCheck.findMany({ ...page, where: { checkedOn: dates, symptom: { userId: patientId } }, select: {
      id: true, checkedOn: true, intensity: true, symptom: { select: { description: true } },
    } }));
    for await (const check of checks) add('MEDICATIONS', `SYMPTOM_CHECK:${check.id}`, dateToDateOnly(check.checkedOn), check.symptom.description, [['Intensidade', score(check.intensity)]], 'Como está agora');
  }

  const included = new Map(records.map((record) => [record.key, record]));
  const idsByType = new Map<LinkedRecordType, string[]>();
  for (const record of records) {
    const [rawType, id] = record.key.split(':');
    const type = linkedRecordTypeSchema.safeParse(rawType);
    if (type.success && id) {
      const ids = idsByType.get(type.data) ?? [];
      ids.push(id);
      idsByType.set(type.data, ids);
    }
  }
  if (idsByType.size && included.size > 1) {
    const sources = [...idsByType].map(([sourceType, ids]) => ({ sourceType, sourceId: { in: ids } }));
    const targets = [...idsByType].map(([targetType, ids]) => ({ targetType, targetId: { in: ids } }));
    const links = batches((page) => db.recordLink.findMany({ ...page, where: { userId: patientId, AND: [{ OR: sources }, { OR: targets }] }, select: { id: true, sourceType: true, sourceId: true, targetType: true, targetId: true } }));
    // O conjunto inclui somente registros do paciente, do período e das áreas selecionadas.
    // Nenhuma consulta é feita para recuperar uma ponta que ficou de fora.
    for await (const link of links) {
      const source = included.get(`${link.sourceType}:${link.sourceId}`);
      const target = included.get(`${link.targetType}:${link.targetId}`);
      if (source && target) {
        charge(200);
        source.related.push(target.key);
        target.related.push(source.key);
      }
    }
  }
  return records.sort((a, b) => a.date.localeCompare(b.date) || areas.indexOf(a.area) - areas.indexOf(b.area) || a.key.localeCompare(b.key));
}
