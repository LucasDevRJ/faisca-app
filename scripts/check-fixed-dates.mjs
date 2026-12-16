// Procura datas fixas (AAAA-MM-DD) perto de hoje em testes que usam a hora real (#497).
// Uma data fixa num teste que roda com o relógio de verdade vence sozinha: foi assim no #397 e no
// #494, quando a pausa dos lembretes passou a ser "no passado" e o teste quebrou à meia-noite.
//
// Olha só os testes que usam a hora real:
// - o Playwright (tests/api e tests/e2e), que fala com a API de testes;
// - os testes do backend que não congelam o relógio (sem vi.setSystemTime ou vi.useFakeTimers).
// Avisa as datas de 7 dias atrás até 30 dias à frente, no fuso America/Sao_Paulo.
// Fica de fora a data dentro de new Date('...'): é o "agora" inventado que o teste passa à função.
// A conferência é por linha, e não pelo arquivo: o teste do #397 passava um "agora" inventado em
// alguns casos e, no mesmo arquivo, pausava os lembretes pela API com a hora real.
// Uma linha com o comentário "data-fixa-ok" também fica de fora: a data é fixa de propósito.
//
// Uso: node scripts/check-fixed-dates.mjs [--strict]
// Sem --strict, só avisa (::warning) e termina com 0, como no PR. Com --strict (rodada semanal na
// main), termina com 1 quando há aviso, para o GitHub mandar e-mail.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DAYS_BEFORE = 7;
export const DAYS_AHEAD = 30;
export const IGNORE_MARK = 'data-fixa-ok';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = [
  { dir: 'tests/api', pattern: /\.spec\.ts$/ },
  { dir: 'tests/e2e', pattern: /\.spec\.ts$/ },
  { dir: 'backend/src', pattern: /\.test\.ts$/ },
];

// Data entre aspas, crases ou seguida de hora ('2026-12-15', "2026-12-15T10:00:00Z", `2026-12-15`).
const DATE_IN_STRING = /['"`](20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?=['"`T])/g;
const FROZEN_CLOCK = /\b(?:setSystemTime|useFakeTimers)\b/;
const INJECTED_NOW = /new Date\(\s*['"`][^'"`]*['"`]\s*\)/g;

export function todayInSaoPaulo(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

export function addDays(date, days) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

// Playwright sempre usa a hora real; o backend, só quando o arquivo não congela o relógio.
export function usesRealClock(path, text) {
  const normalized = path.split(sep).join('/');
  if (/^tests\/(api|e2e)\//.test(normalized)) return true;
  return !FROZEN_CLOCK.test(text);
}

export function findNearDates(text, today) {
  const from = addDays(today, -DAYS_BEFORE);
  const to = addDays(today, DAYS_AHEAD);
  const found = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (line.includes(IGNORE_MARK)) return;
    for (const match of line.replace(INJECTED_NOW, '').matchAll(DATE_IN_STRING)) {
      const date = match[1];
      const repeated = found.some((hit) => hit.line === index + 1 && hit.date === date);
      if (date >= from && date <= to && !repeated) found.push({ line: index + 1, date, days: daysBetween(today, date) });
    }
  });
  return found;
}

export function describe(days) {
  if (days < 0) return `venceu há ${-days} ${-days === 1 ? 'dia' : 'dias'}`;
  if (days === 0) return 'vence hoje';
  return `vence em ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

// Escapa o texto como o @actions/core, para um nome de arquivo com vírgula, dois-pontos ou quebra de
// linha não mudar o aviso nem abrir outro comando no log do GitHub Actions.
function escapeData(text) {
  return String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function escapeProperty(text) {
  return escapeData(text).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

export function warningLine({ path, line, date, days }) {
  return (
    `::warning file=${escapeProperty(path)},line=${line}::` +
    escapeData(
      `Data fixa ${date} ${describe(days)}. Este teste usa a hora real: calcule a data a partir de hoje ` +
        `ou marque a linha com // ${IGNORE_MARK} se ela for fixa de propósito.`,
    )
  );
}

function listFiles(dir, pattern) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : listFiles(path, pattern);
    return pattern.test(entry.name) ? [path] : [];
  });
}

export function scan(root = ROOT, today = todayInSaoPaulo()) {
  return FOLDERS.flatMap(({ dir, pattern }) =>
    listFiles(join(root, dir), pattern).flatMap((file) => {
      const path = relative(root, file).split(sep).join('/');
      const text = readFileSync(file, 'utf8');
      if (!usesRealClock(path, text)) return [];
      return findNearDates(text, today).map((hit) => ({ path, ...hit }));
    }),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const strict = process.argv.includes('--strict');
  const today = todayInSaoPaulo();
  const hits = scan(ROOT, today);
  for (const hit of hits) console.log(warningLine(hit));
  console.log(
    hits.length === 0
      ? `Nenhuma data fixa perto de ${today} nos testes que usam a hora real.`
      : `${hits.length} data(s) fixa(s) perto de ${today} nos testes que usam a hora real.`,
  );
  if (strict && hits.length > 0) process.exitCode = 1;
}
