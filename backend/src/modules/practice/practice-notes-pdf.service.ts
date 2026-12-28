import { AppError } from '../../errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { dateOnlyToDate, dateToDateOnly } from '../../lib/dates.js';
import { pdfFailure, withPdfSlot } from '../../lib/pdf-document.js';
import { prisma } from '../../lib/prisma.js';
import type { AuthSession } from '../../middlewares/require-auth.js';
import { requireNoteKeys } from './practice-notes-crypto.js';
import { notesPdfTooLarge, renderNotesPdf, type NotesPdf, type NotesPdfVersion } from './practice-notes-pdf.js';
import { assertStillReader } from './practice-notes-reader.js';
import type { PracticeNotesPdfInput, PracticeNotesPeriod } from './practice-notes.schema.js';
import { noteSelect, readText } from './practice-notes.service.js';
import { ownedPracticePatient } from './practice-patients.service.js';

// Os registros de uma ficha em PDF (DEC-201): tudo, para a psicóloga guardar, ou a cópia que ela entrega.

// Do prontuário, a que o paciente tem direito. O reservado é documental, de uso restrito da psicóloga
// (CFP 1/2009). Um tipo novo fica de fora da cópia até alguém decidir que entra.
const PATIENT_KINDS = ['DEMANDA', 'EVOLUCAO', 'ENCERRAMENTO'] as const;
const forPatientCopy = {
  kind: { in: [...PATIENT_KINDS] }, finalizedAt: { not: null }, voidedAt: null,
} satisfies Prisma.PracticeNoteWhereInput;

// Bem mais do que cabe nas 300 páginas. Recusa antes de trazer do banco, para um pedido não encher a memória.
const MAX_NOTES = 6000;
const MAX_STORED_BYTES = 4_000_000;

// A versão atual de cada registro. O dia que conta é o dela.
function currentNotes(practicePatientId: string, { from, to }: PracticeNotesPeriod) {
  return {
    practicePatientId,
    supersededAt: null,
    occurredOn: { gte: from && dateOnlyToDate(from), lte: to && dateOnlyToDate(to) },
  } satisfies Prisma.PracticeNoteWhereInput;
}

// Para a janela do PDF dizer o que vai e o que fica fora, sem abrir nenhum texto.
export async function summarizePracticeNotes(professionalId: string, practicePatientId: string, period: PracticeNotesPeriod) {
  const patient = await ownedPracticePatient(prisma, professionalId, practicePatientId);
  const notes = await prisma.practiceNote.findMany({
    where: currentNotes(patient.id, period), select: { kind: true, finalizedAt: true, voidedAt: true },
  });
  const summary = { finalized: 0, reserved: 0, drafts: 0, voided: 0 };
  for (const { kind, finalizedAt, voidedAt } of notes) {
    if (voidedAt) summary.voided += 1;
    else if (!finalizedAt) summary.drafts += 1;
    else if (PATIENT_KINDS.some((allowed) => allowed === kind)) summary.finalized += 1;
    else summary.reserved += 1;
  }
  return summary;
}

async function readNotes(
  db: Prisma.TransactionClient, professionalId: string, practicePatientId: string, { type, from, to }: PracticeNotesPdfInput,
): Promise<NotesPdf> {
  const ring = requireNoteKeys();
  const forPatient = type === 'PATIENT_COPY';
  const patient = await ownedPracticePatient(db, professionalId, practicePatientId);
  const { name, fullName, councilNumber } = await db.user.findUniqueOrThrow({
    where: { id: professionalId }, select: { name: true, fullName: true, councilNumber: true },
  });

  const current = await db.practiceNote.findMany({
    where: { ...currentNotes(patient.id, { from, to }), ...(forPatient && forPatientCopy) },
    orderBy: [{ occurredOn: 'asc' }, { createdAt: 'asc' }, { noteId: 'asc' }],
    take: MAX_NOTES + 1,
    select: { noteId: true },
  });
  if (current.length === 0) {
    const where = `${forPatient ? 'para a cópia' : 'para este PDF'}${from || to ? ' no período escolhido' : ''}`;
    const reason = forPatient ? ' Reservados, rascunhos e anulados não entram nela.' : '';
    throw new AppError(409, 'PRACTICE_NOTES_PDF_EMPTY', `Não há registros ${where}.${reason}`);
  }
  if (current.length > MAX_NOTES) throw notesPdfTooLarge();

  const ids = current.map(({ noteId }) => noteId);
  const [stored] = await db.$queryRaw<{ bytes: number }[]>`
    SELECT sum(octet_length("content"))::float8 AS "bytes" FROM "PracticeNote"
    WHERE "noteId" = ANY(${ids}::uuid[]) AND (${!forPatient} OR "supersededAt" IS NULL)
  `;
  if (stored!.bytes > MAX_STORED_BYTES) throw notesPdfTooLarge();

  const versions = new Map<string, NotesPdfVersion[]>(ids.map((id) => [id, []]));
  for (const row of await db.practiceNote.findMany({
    // Na cópia, o filtro vale também aqui: o que ela leva não depende só do que a consulta de cima encontrou.
    where: { noteId: { in: ids }, ...(forPatient && { ...forPatientCopy, supersededAt: null }) },
    orderBy: { version: 'desc' },
    select: noteSelect,
  })) {
    const { noteId, version, kind, occurredOn, finalizedAt, voidedAt } = row;
    const text = readText(ring, professionalId, row);
    // Uma cópia entregue com um buraco passaria por completa.
    if (forPatient && text === null) {
      throw new AppError(409, 'PRACTICE_NOTES_UNREADABLE', 'Um dos registros não abriu, e a cópia sairia incompleta. Fale com a equipe do Faísca.');
    }
    versions.get(noteId)!.push({ version, kind, occurredOn: dateToDateOnly(occurredOn), text, finalizedAt, voidedAt });
  }
  return {
    forPatient, patientName: patient.name, professional: { name: fullName ?? name, councilNumber }, from, to,
    notes: [...versions.values()].map(([latest, ...previous]) => ({ ...latest!, previous })),
  };
}

export function createNotesPdf(
  session: AuthSession, notesToken: string | null, practicePatientId: string, input: PracticeNotesPdfInput,
): Promise<Buffer> {
  return withPdfSlot(session.userId, async () => {
    const document = await prisma.$transaction(
      (db) => readNotes(db, session.userId, practicePatientId, input), { isolationLevel: 'RepeatableRead', timeout: 30_000 },
    );
    const pdf = await renderNotesPdf(document).catch((error: unknown) => { throw pdfFailure(error); });
    await assertStillReader(session, notesToken);
    return pdf;
  });
}
