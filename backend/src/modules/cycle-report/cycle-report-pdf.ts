import { setImmediate } from 'node:timers/promises';
import { AppError } from '../../errors/app-error.js';
import { APP_TIME_ZONE, brazilianDate, dateOnlyToDate } from '../../lib/dates.js';
import { BORDER, GREEN, INK, MARGIN, MUTED, openPdf } from '../../lib/pdf-document.js';
import type { ReportRecord } from './cycle-report-records.js';
import { REPORT_AREA_INFO } from './cycle-report.schema.js';

export type ReportPeriod = { from: string; to: string; sessionDate: string | null; sessionTime: string | null; truncated: boolean };

const dayLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
const generatedLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: APP_TIME_ZONE, dateStyle: 'short', timeStyle: 'short' });

const tooLarge = () => new AppError(413, 'REPORT_TOO_LARGE', 'Este relatório é muito grande. Selecione menos áreas e tente novamente.');

export async function renderCycleReport(period: ReportPeriod, patientName: string, records: ReportRecord[], generatedAt = new Date()): Promise<Buffer> {
  const pdf = openPdf('Faísca - Registros do ciclo da consulta', tooLarge);
  const { doc, width, line, ensureSpace, writeText, text } = pdf;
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
      // Desenhar ocupa a API inteira por alguns milissegundos: entre um texto e outro, ela atende os outros pedidos.
      await setImmediate();
    }
    for (const key of new Set(record.related)) {
      const target = byKey.get(key);
      if (target) {
        ensureSpace(25);
        text(`Registro relacionado · ${numbers.get(key)} — ${REPORT_AREA_INFO[target.area].label}, ${brazilianDate(target.date)}`, 'Body', 9, GREEN);
        await setImmediate();
      }
    }
    doc.moveDown(0.25);
    line();
    await setImmediate();
  }
  ensureSpace(52);
  doc.moveDown(0.3);
  text('Documento privado', 'Bold', 10, GREEN);
  text('Guarde este arquivo em um lugar seguro. Cópias baixadas ou impressas ficam fora do controle do Faísca. Os relatos e as medidas são os valores registrados pela pessoa.', 'Body', 9, MUTED);
  pdf.noteUnsupported();

  return pdf.finish({
    header: 'Faísca · Registros do ciclo',
    detail: `${brazilianDate(period.from)} a ${brazilianDate(period.to)}`,
    footer: 'Faísca · Documento privado',
  });
}
