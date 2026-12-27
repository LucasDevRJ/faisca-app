import PDFDocument from 'pdfkit';
import { createRequire } from 'node:module';
import { AppError } from '../../errors/app-error.js';
import { APP_TIME_ZONE, dateOnlyToDate } from '../../lib/dates.js';
import { brazilianDate, type ReportRecord } from './cycle-report-records.js';
import { REPORT_AREA_INFO } from './cycle-report.schema.js';

export type ReportPeriod = { from: string; to: string; sessionDate: string | null; sessionTime: string | null; truncated: boolean };

const require = createRequire(import.meta.url);
const fonts = {
  Body: require.resolve('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
  Bold: require.resolve('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  Heading: require.resolve('@expo-google-fonts/nunito/700Bold/Nunito_700Bold.ttf'),
  Emoji: require.resolve('@expo-google-fonts/noto-emoji/400Regular/NotoEmoji_400Regular.ttf'),
};
type FontName = keyof typeof fonts;
type FontReader = { hasGlyphForCodePoint(codePoint: number): boolean };
const fontkit = require('fontkit') as { openSync(path: string): FontReader };
const fontReaders = new Map<FontName, FontReader>();
const graphemes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });

function supports(font: FontName, value: string) {
  let reader = fontReaders.get(font);
  if (!reader) {
    reader = fontkit.openSync(fonts[font]);
    fontReaders.set(font, reader);
  }
  for (const character of value) {
    const code = character.codePointAt(0)!;
    // Quebras e seletores de apresentação fazem parte do texto, sem glifo próprio.
    if (character === '\n' || character === '\r' || character === '\t' || code === 0x200d || code === 0xfe0f || code === 0xfe0e) continue;
    if (!reader.hasGlyphForCodePoint(code)) return false;
  }
  return true;
}

// Mantém os emojis comuns como caracteres monocrômicos na impressão. Se nenhuma fonte local
// conhece um caractere, preserva seu código em texto e avisa, em vez de imprimir um quadrado vazio.
export function reportFontRuns(value: string, font: FontName) {
  if (supports(font, value)) return { runs: [{ font, value }], unsupported: false };
  const runs: { font: FontName; value: string }[] = [];
  let unsupported = false;
  for (const { segment } of graphemes.segment(value)) {
    const matching = supports(font, segment) ? font : supports('Body', segment) ? 'Body' : supports('Emoji', segment) ? 'Emoji' : null;
    const used = matching ?? font;
    const part = matching ? segment : `[${[...segment].map((character) => `U+${character.codePointAt(0)!.toString(16).toUpperCase()}`).join(' ')}]`;
    if (!matching) unsupported = true;
    const previous = runs.at(-1);
    if (previous?.font === used) previous.value += part;
    else runs.push({ font: used, value: part });
  }
  return { runs, unsupported };
}
const INK = '#23302e';
const MUTED = '#5a6662';
const GREEN = '#4f6f58';
const BORDER = '#d9e3db';
const MARGIN = 48;
const TOP = 64;
const BOTTOM = 53;
const dayLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
const generatedLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: APP_TIME_ZONE, dateStyle: 'short', timeStyle: 'short' });

// Logo vetorial do Faísca (frontend/public/icon.svg), sem arquivo externo nem carregamento remoto.
function drawLogo(doc: PDFKit.PDFDocument, x: number, y: number) {
  doc.save().translate(x, y).scale(28 / 512);
  doc.roundedRect(0, 0, 512, 512, 112).fill(GREEN);
  doc.path('M256 96 C270 196 316 242 416 256 C316 270 270 316 256 416 C242 316 196 270 96 256 C196 242 242 196 256 96 Z').fill('#fbf7f1');
  doc.circle(366, 146, 26).fill('#e8a56b').restore();
}

export async function renderCycleReport(period: ReportPeriod, patientName: string, records: ReportRecord[], generatedAt = new Date()): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margins: { top: TOP, bottom: BOTTOM, left: MARGIN, right: MARGIN },
    autoFirstPage: false, bufferPages: true, info: { Title: 'Faísca - Registros do ciclo da consulta', Author: 'Faísca' } });
  for (const [name, path] of Object.entries(fonts)) doc.registerFont(name, path);
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.once('end', () => resolve(Buffer.concat(chunks)));
    doc.once('error', reject);
  });
  let pageCount = 0;
  doc.on('pageAdded', () => {
    if (++pageCount > 300) {
      doc.destroy();
      throw new AppError(413, 'REPORT_TOO_LARGE', 'Este relatório é muito grande. Selecione menos áreas e tente novamente.');
    }
  });

  const width = () => doc.page.width - 2 * MARGIN;
  const line = (color = BORDER) => {
    doc.save().strokeColor(color).lineWidth(0.7).moveTo(MARGIN, doc.y).lineTo(doc.page.width - MARGIN, doc.y).stroke().restore();
    doc.y += 6;
  };
  const ensureSpace = (height: number) => { if (doc.y + height > doc.page.height - BOTTOM) doc.addPage(); };
  let containsUnsupported = false;
  let drawnRuns = 0;
  const writeText = (value: string, font: FontName, size: number, color: string, options: PDFKit.Mixins.TextOptions, x?: number, y?: number) => {
    const { runs, unsupported } = reportFontRuns(value, font);
    drawnRuns += runs.length;
    if (drawnRuns > 40_000) {
      doc.destroy();
      throw new AppError(413, 'REPORT_TOO_LARGE', 'Este relatório é muito grande. Selecione menos áreas e tente novamente.');
    }
    containsUnsupported ||= unsupported;
    runs.forEach((run, index) => {
      const runOptions = { ...options, continued: index < runs.length - 1 || options.continued };
      doc.font(run.font).fontSize(size).fillColor(color);
      if (index === 0 && x !== undefined && y !== undefined) doc.text(run.value, x, y, runOptions);
      else doc.text(run.value, runOptions);
    });
  };
  const text = (value: string, font: FontName = 'Body', size = 10.5, color = INK) => {
    writeText(value, font, size, color, { width: width(), lineGap: 2 }, MARGIN, doc.y);
  };

  doc.addPage();
  drawLogo(doc, MARGIN, TOP);
  doc.font('Heading').fontSize(19).fillColor(INK).text('Faísca', MARGIN + 36, TOP + 2, { lineBreak: false });
  doc.x = MARGIN;
  doc.y = TOP + 37;
  line();
  text('Registros do ciclo da consulta', 'Heading', 24);
  text(`Registros de ${patientName}`, 'Body', 10, MUTED);
  doc.moveDown(0.6);
  const metaY = doc.y;
  const metaWidth = (width() - 24) / 3;
  const metadata = [
    ['Período do ciclo', `${brazilianDate(period.from)} a ${brazilianDate(period.to)}`],
    ['Consulta', period.sessionDate ? brazilianDate(period.sessionDate) : 'Ciclo em aberto'],
    ['Gerado em (Brasília)', generatedLabel.format(generatedAt)],
  ] as const;
  doc.roundedRect(MARGIN, metaY, width(), 48, 7).lineWidth(0.7).strokeColor(BORDER).stroke();
  metadata.forEach(([label, value], index) => {
    const x = MARGIN + 10 + index * metaWidth;
    doc.font('Body').fontSize(8.5).fillColor(MUTED).text(label, x, metaY + 8, { width: metaWidth - 6 });
    doc.font('Bold').fontSize(9.5).fillColor(INK).text(value, x, metaY + 22, { width: metaWidth - 6 });
  });
  doc.x = MARGIN;
  doc.y = metaY + 55;
  if (period.truncated) text('O ciclo passou de 42 dias. O documento inclui os 42 dias mais recentes.', 'Body', 9, MUTED);
  doc.moveDown(0.5);

  const numbers = new Map(records.map((record, index) => [record.key, `R${index + 1}`]));
  const byKey = new Map(records.map((record) => [record.key, record]));
  let currentDay = '';
  for (const record of records) {
    ensureSpace(record.date !== currentDay ? 94 : 60);
    if (record.date !== currentDay) {
      currentDay = record.date;
      const label = dayLabel.format(dateOnlyToDate(currentDay));
      text(`${label[0]!.toLocaleUpperCase('pt-BR')}${label.slice(1)} · ${brazilianDate(currentDay)}`, 'Heading', 13);
      line(GREEN);
    }
    text(`${REPORT_AREA_INFO[record.area].label.toLocaleUpperCase('pt-BR')}${record.status ? ` · ${record.status}` : ''} · ${numbers.get(record.key)}`, 'Bold', 8.5, GREEN);
    text(record.title, 'Heading', 12.5);
    for (const [label, value] of record.fields) {
      ensureSpace(32);
      writeText(`${label} · `, 'Bold', 10.3, GREEN, { width: width(), continued: true, lineGap: 2 }, MARGIN, doc.y);
      writeText(value, 'Body', 10.3, INK, { continued: false, lineGap: 2 });
      doc.moveDown(0.16);
    }
    for (const key of new Set(record.related)) {
      const target = byKey.get(key);
      if (target) {
        ensureSpace(25);
        text(`Registro relacionado · ${numbers.get(key)} — ${REPORT_AREA_INFO[target.area].label}, ${brazilianDate(target.date)}`, 'Body', 9, GREEN);
      }
    }
    doc.moveDown(0.25);
    line();
  }
  ensureSpace(52);
  doc.moveDown(0.3);
  text('Documento privado', 'Bold', 10, GREEN);
  text('Guarde este arquivo em um lugar seguro. Cópias baixadas ou impressas ficam fora do controle do Faísca. Os relatos e as medidas são os valores registrados pela pessoa.', 'Body', 9, MUTED);
  if (containsUnsupported) text('Alguns caracteres sem fonte disponível aparecem com seu código Unicode (U+…).', 'Body', 9, MUTED);

  // O rodapé é desenhado após a paginação para incluir o total correto, inclusive com textos longos.
  const pages = doc.bufferedPageRange();
  for (let index = pages.start; index < pages.start + pages.count; index += 1) {
    doc.switchToPage(index);
    doc.page.margins.bottom = 0;
    // O cabeçalho é desenhado fora do fluxo, para não interferir numa frase que atravessa páginas.
    if (index > pages.start) {
      doc.font('Heading').fontSize(12).fillColor(INK).text('Faísca · Registros do ciclo', MARGIN, 28, { lineBreak: false });
      doc.font('Body').fontSize(9).fillColor(MUTED).text(`${brazilianDate(period.from)} a ${brazilianDate(period.to)}`, MARGIN, 33, { width: width(), align: 'right', lineBreak: false });
      doc.strokeColor(BORDER).lineWidth(0.6).moveTo(MARGIN, 49).lineTo(doc.page.width - MARGIN, 49).stroke();
    }
    const y = doc.page.height - 34;
    doc.strokeColor(BORDER).lineWidth(0.6).moveTo(MARGIN, y - 6).lineTo(doc.page.width - MARGIN, y - 6).stroke();
    doc.font('Body').fontSize(8).fillColor(MUTED).text('Faísca · Documento privado', MARGIN, y, { width: width() / 2, lineBreak: false });
    doc.text(`Página ${index + 1} de ${pages.count}`, MARGIN + width() / 2, y, { width: width() / 2, align: 'right', lineBreak: false });
  }
  doc.end();
  return result;
}
