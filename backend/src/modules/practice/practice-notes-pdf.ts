import { setImmediate } from 'node:timers/promises';
import { AppError } from '../../errors/app-error.js';
import type { PracticeNoteKind } from '../../generated/prisma/client.js';
import { brazilianDate, formatWhen, todayInAppZone } from '../../lib/dates.js';
import { GREEN, INK, MARGIN, MUTED, openPdf } from '../../lib/pdf-document.js';

// PDF dos registros de sessão (DEC-201). Só desenha o que recebe: quem decide o que entra em cada um é o
// practice-notes-pdf.service.ts.

export type NotesPdfVersion = {
  version: number;
  kind: PracticeNoteKind;
  // Dia do atendimento, 'AAAA-MM-DD'.
  occurredOn: string;
  // null quando o texto não abriu.
  text: string | null;
  finalizedAt: Date | null;
  voidedAt: Date | null;
};

export type NotesPdf = {
  forPatient: boolean;
  patientName: string;
  professional: { name: string; councilNumber: string | null };
  from?: string;
  to?: string;
  // Do atendimento mais antigo ao mais recente; as versões anteriores, da mais nova para a mais velha.
  notes: (NotesPdfVersion & { previous: NotesPdfVersion[] })[];
};

const KIND_LABELS: Record<PracticeNoteKind, string> = {
  DEMANDA: 'Demanda e objetivos',
  EVOLUCAO: 'Evolução',
  ENCERRAMENTO: 'Encerramento',
  RESERVADO: 'Reservado · uso restrito',
};

export const notesPdfTooLarge = () => new AppError(413, 'PRACTICE_PDF_TOO_LARGE', 'O PDF ficou grande demais. Escolha um período menor.');

const dayOf = (when: Date) => brazilianDate(todayInAppZone(when));

function periodLabel({ from, to, notes }: NotesPdf) {
  if (from && !to) return `A partir de ${brazilianDate(from)}`;
  if (to && !from) return `Até ${brazilianDate(to)}`;
  const first = from ?? notes[0]!.occurredOn;
  const last = to ?? notes.at(-1)!.occurredOn;
  return first === last ? brazilianDate(first) : `${brazilianDate(first)} a ${brazilianDate(last)}`;
}

function noteLabel({ kind, version, finalizedAt, voidedAt }: NotesPdfVersion) {
  const parts = [KIND_LABELS[kind]];
  if (!finalizedAt) parts.push('rascunho, não finalizado');
  if (version > 1 && finalizedAt) parts.push(`corrigido em ${dayOf(finalizedAt)}`);
  if (voidedAt) parts.push(`anulado em ${dayOf(voidedAt)}`);
  return parts.join(' · ').toLocaleUpperCase('pt-BR');
}

// O tipo e o dia só aparecem quando a correção mudou um deles.
function previousLabel(previous: NotesPdfVersion, current: NotesPdfVersion) {
  const parts = [`Versão anterior, de ${dayOf(previous.finalizedAt!)}`];
  if (previous.kind !== current.kind) parts.push(KIND_LABELS[previous.kind]);
  if (previous.occurredOn !== current.occurredOn) parts.push(`atendimento de ${brazilianDate(previous.occurredOn)}`);
  return parts.join(' · ');
}

export async function renderNotesPdf(document: NotesPdf, generatedAt = new Date()): Promise<Buffer> {
  const { forPatient, patientName, professional, notes } = document;
  const title = forPatient ? 'Cópia para o paciente' : 'Arquivo da psicóloga';
  const signature = [professional.name, professional.councilNumber].filter(Boolean).join(' · ');
  // O título do arquivo não leva o nome de ninguém: ele aparece na aba do navegador e no histórico.
  const pdf = openPdf(`Faísca - Registros de sessão - ${title}`, notesPdfTooLarge);
  const { doc, width, line, ensureSpace, text, infoBox, callout, quote } = pdf;

  const writeNote = (value: string | null, indent = 0) => {
    if (value === null) text('Este texto não abriu e não está neste arquivo. Ele continua guardado no Faísca: fale com a equipe.', 'Bold', 10, INK, indent);
    else text(value, 'Body', 10.5, INK, indent);
  };

  text(title, 'Heading', 24);
  text(`Registros da sessão de ${patientName}`, 'Body', 10, MUTED);
  doc.moveDown(0.6);
  infoBox([
    ['Psicóloga', [professional.name, professional.councilNumber].filter(Boolean).join('\n')],
    ['Período', periodLabel(document)],
    ['Gerado em (Brasília)', formatWhen(generatedAt)],
  ]);

  if (!forPatient) {
    const versions = notes.flatMap(({ previous, ...current }) => [current, ...previous]);
    callout('Não entregar ao paciente.', versions.some(({ kind }) => kind === 'RESERVADO')
      ? 'Traz registros reservados.'
      : 'Para entregar, use a Cópia para o paciente.');
    if (versions.some((version) => version.text === null)) {
      callout('Arquivo incompleto.', 'Alguns textos não abriram, e o lugar de cada um está marcado. Eles continuam guardados no Faísca: fale com a equipe.');
    }
  }

  let dayAbove = '';
  for (const { previous, ...note } of notes) {
    ensureSpace(84);
    // O dia aparece de novo quando a página muda, para nenhum registro ficar sem data numa folha solta.
    const day = `${note.occurredOn} ${pdf.pageNumber()}`;
    if (day !== dayAbove) {
      dayAbove = day;
      text(brazilianDate(note.occurredOn), 'Heading', 13);
      line(GREEN);
    }
    text(noteLabel(note), 'Bold', 8.5, GREEN);
    writeNote(note.text);
    for (const version of previous) {
      // Desenhar ocupa a API inteira por alguns milissegundos: entre um texto e outro, ela atende os outros pedidos.
      await setImmediate();
      doc.moveDown(0.4);
      ensureSpace(36);
      quote((indent) => {
        text(previousLabel(version, note), 'Body', 9, MUTED, indent);
        writeNote(version.text, indent);
      });
    }
    doc.moveDown(0.8);
    await setImmediate();
  }

  if (forPatient) {
    ensureSpace(140);
    line();
    text('Esta cópia traz os registros finalizados do prontuário no período indicado. Os corrigidos aparecem com o texto atual. Registros documentais de uso restrito da psicóloga, rascunhos e registros anulados não fazem parte dela.', 'Body', 9, MUTED);
  }
  pdf.noteUnsupported();
  if (forPatient) {
    ensureSpace(64);
    const y = doc.y + 40;
    doc.save().strokeColor(INK).lineWidth(0.7).moveTo(MARGIN, y).lineTo(MARGIN + width() * 0.6, y).stroke().restore();
    doc.y = y + 5;
    text(signature, 'Body', 9, MUTED);
  }

  return pdf.finish({ header: `Faísca · ${title}`, detail: patientName, footer: 'Faísca · Documento sigiloso' });
}
