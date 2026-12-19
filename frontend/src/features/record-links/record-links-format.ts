import { startOfWeek } from '../activities/week';
import type { LinkedRecordType, RecordLocation } from './record-links-api';

// Nome de cada tipo de registro nas ligações.
export const TYPE_LABEL: Record<LinkedRecordType, string> = {
  ACTIVITY: 'Atividade', THOUGHT_RECORD: 'Pensamento', TENSION_EPISODE: 'Episódio de tensão', ACTION: 'Ação',
  PLAN: 'Plano', PLAN_ENTRY: 'Registro de plano', TASK: 'Tarefa', SLEEP_MOOD: 'Sono e humor', MEDICATION: 'Remédio do dia',
};

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function recordAnchorId(id: string): string {
  return `registro-${id}`;
}

export function dayRecordAnchorId(date: string): string {
  return `registro-dia-${date}`;
}

const PATIENT_PATH: Record<LinkedRecordType, string> = {
  ACTIVITY: '/registros', THOUGHT_RECORD: '/pensamentos', TENSION_EPISODE: '/tensao', ACTION: '/acao',
  PLAN: '/planos', PLAN_ENTRY: '/planos', TASK: '/tarefas', SLEEP_MOOD: '/sono-humor', MEDICATION: '/sono-humor',
};

const THERAPIST_TAB: Partial<Record<LinkedRecordType, string>> = {
  THOUGHT_RECORD: 'pensamentos', TENSION_EPISODE: 'tensao', ACTION: 'acao', PLAN: 'planos',
  PLAN_ENTRY: 'planos', TASK: 'tarefas', SLEEP_MOOD: 'sono-humor', MEDICATION: 'sono-humor',
};

export function recordLinkHref(record: Omit<RecordLocation, 'type'> & { type: LinkedRecordType | 'ABOUT_ME' }, patientId?: string): string {
  if (record.type === 'ABOUT_ME') return patientId ? `/pacientes/${encodeURIComponent(patientId)}#patient-about-title` : '/conta#sobre-mim';
  const anchor = record.type === 'SLEEP_MOOD' || record.type === 'MEDICATION'
    ? dayRecordAnchorId(record.date)
    : recordAnchorId(record.id);
  const planId = record.type === 'PLAN' ? record.id : record.type === 'PLAN_ENTRY' ? record.parentId : undefined;

  if (patientId) {
    const params = new URLSearchParams({ semana: startOfWeek(record.date), meses: '3', ate: record.date });
    const tab = THERAPIST_TAB[record.type];
    if (tab) params.set('aba', tab);
    if (planId) params.set('plano', planId);
    return `/pacientes/${encodeURIComponent(patientId)}?${params.toString()}#${anchor}`;
  }

  const path = record.type === 'PLAN' || record.type === 'PLAN_ENTRY'
    ? planId ? `/planos/${encodeURIComponent(planId)}` : PATIENT_PATH[record.type]
    : PATIENT_PATH[record.type];
  if (record.type === 'TASK') return `${path}#${anchor}`;
  return `${path}?semana=${startOfWeek(record.date)}#${anchor}`;
}

// A API envia o dia em ISO (AAAA-MM-DD), já sem horário ou fuso.
export function formatRecordDate(date: string): string {
  const match = DATE_ONLY.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date;
}

// Prévia local e previsível: usa a primeira frase curta ou um trecho no limite de palavras.
// Não tenta interpretar nem reescrever o conteúdo clínico do registro.
export function recordTitlePreview(title: string, maxLength = 56): string {
  const normalized = title.replace(/\s+/gu, ' ').trim();
  const characters = Array.from(normalized);
  const limit = Math.max(1, Math.floor(maxLength));
  if (characters.length <= limit) return normalized;

  const sentenceEnd = characters.findIndex((character, index) =>
    /[.!?]/u.test(character) && (index === characters.length - 1 || /\s/u.test(characters[index + 1] ?? '')),
  );
  if (sentenceEnd >= 0 && sentenceEnd + 1 <= limit) {
    return characters.slice(0, sentenceEnd + 1).join('');
  }

  const preview = characters.slice(0, limit);
  const lastSpace = preview.lastIndexOf(' ');
  const end = lastSpace >= limit * 0.5 ? lastSpace : limit;
  return `${preview.slice(0, end).join('').trimEnd()}…`;
}

// Data curta no cartão da ligação: "29/11" no ano corrente e "29/11/2025" nos outros.
export function formatShortRecordDate(date: string, today: Date = new Date()): string {
  const match = DATE_ONLY.exec(date);
  if (!match) return date;
  return Number(match[1]) === today.getFullYear() ? `${match[3]}/${match[2]}` : `${match[3]}/${match[2]}/${match[1]}`;
}

// A medida vem da API numa linha só ("Crença 7/10 · TRISTEZA 7/10"): cada parte vira uma etiqueta.
// As emoções chegam em maiúsculas (o valor do domínio); na etiqueta, só a primeira letra fica grande.
export function measureChips(measure: string): string[] {
  return measure
    .split(' · ')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => part.replace(/\p{Lu}{2,}/gu, (word) => word.charAt(0) + word.slice(1).toLocaleLowerCase('pt-BR')));
}
