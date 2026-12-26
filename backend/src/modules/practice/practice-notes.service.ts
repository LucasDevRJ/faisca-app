import { randomUUID } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';
import { Prisma } from '../../generated/prisma/client.js';
import { dateOnlyToDate, dateToDateOnly, todayInAppZone } from '../../lib/dates.js';
import { textKeyId, UnknownTextKeyError, UnreadableTextError, type KeyRing } from '../../lib/encrypted-text.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { lockTransaction } from '../../lib/transaction-lock.js';
import { practiceUnavailable } from './practice-agenda.service.js';
import { openNote, requireNoteKeys, sealNote } from './practice-notes-crypto.js';
import {
  PRACTICE_NOTE_MAX_VERSIONS, type PracticeNoteCorrection, type PracticeNoteDraft, type PracticeNoteInput,
} from './practice-notes.schema.js';

// Registros de sessão do Consultório (DEC-193). O rascunho muda à vontade; finalizado, o registro
// não é editado nem apagado: a correção grava outra versão e a anulação o deixa no histórico.
// A dona vem sempre da sessão, e todo texto entra e sai cifrado do banco.

const PAGE_SIZE = 20;

const noteSelect = {
  noteId: true,
  version: true,
  practicePatientId: true,
  kind: true,
  occurredOn: true,
  content: true,
  revision: true,
  createdAt: true,
  updatedAt: true,
  finalizedAt: true,
  voidedAt: true,
  consultation: { select: { id: true, startsAt: true } },
} satisfies Prisma.PracticeNoteSelect;

type NoteRow = Prisma.PracticeNoteGetPayload<{ select: typeof noteSelect }>;

// O mesmo 403 para o que não existe e para o que é de outra profissional.
const patientUnavailable = () => new AppError(403, 'FORBIDDEN', 'Você não tem acesso a esta ficha.');
const noteUnavailable = () => new AppError(403, 'FORBIDDEN', 'Você não tem acesso a este registro.');
const finalized = () => new AppError(409, 'PRACTICE_NOTE_FINALIZED', 'Este registro já foi finalizado. Para mudar algo, faça uma correção.');
const notFinal = () => new AppError(409, 'PRACTICE_NOTE_NOT_FINAL', 'Este registro ainda é um rascunho. Você pode continuar escrevendo ou apagar.');
const voided = () => new AppError(409, 'PRACTICE_NOTE_VOIDED', 'Este registro foi anulado e não pode mais ser alterado.');
const changed = () => new AppError(409, 'PRACTICE_NOTE_CHANGED', 'O registro mudou em outra janela. Atualize a página antes de continuar.');
const unreadable = () => new AppError(409, 'PRACTICE_NOTE_UNREADABLE', 'Este rascunho não abriu, mas continua guardado. Fale com a equipe do Faísca antes de mexer nele.');
const tooManyVersions = () => new AppError(409, 'PRACTICE_NOTE_TOO_MANY_VERSIONS', 'Este registro chegou ao limite de correções. Anule este e escreva um novo.');

// Um texto que não abre não pode esconder os outros: ele volta como null e a tela avisa. Acontece se
// alguém mexeu nele no banco ou se falta a chave antiga só dele. A chave errada para todos os registros
// já parou o pedido na rota (ensureNoteKeys).
function readText(ring: KeyRing, professionalId: string, row: NoteRow): string | null {
  try {
    return openNote(ring, { professionalId, ...row }, row.content);
  } catch (error) {
    if (!(error instanceof UnreadableTextError || error instanceof UnknownTextKeyError)) throw error;
    logger.error({ noteId: row.noteId, version: row.version, keyId: textKeyId(row.content) }, 'Um registro de sessão não abriu');
    return null;
  }
}

function toPublicNote(row: NoteRow, text: string | null) {
  return {
    id: row.noteId,
    version: row.version,
    revision: row.revision,
    status: row.voidedAt ? 'VOID' : row.finalizedAt ? 'FINAL' : 'DRAFT',
    kind: row.kind,
    occurredOn: dateToDateOnly(row.occurredOn),
    consultation: row.consultation,
    text,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    finalizedAt: row.finalizedAt,
    voidedAt: row.voidedAt,
  };
}

// Abre de novo o que acabou de ser gravado. Se não abrir, o erro desfaz a transação inteira.
function toSavedNote(ring: KeyRing, professionalId: string, row: NoteRow) {
  return toPublicNote(row, openNote(ring, { professionalId, ...row }, row.content));
}

// Uma gravação por vez para cada profissional: conferir o estado e gravar acontecem juntos, sem que
// outra aba finalize ou corrija no meio.
function noteWrite<T>(professionalId: string, run: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await lockTransaction(tx, `practice-notes:${professionalId}`);
    return run(tx);
  }).catch((error: unknown) => {
    if (error instanceof AppError) throw error;
    // Só o código: o erro do driver pode repetir valores da linha.
    logger.error({ code: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : 'UNKNOWN' }, 'Falha ao gravar registro de sessão');
    throw new AppError(500, 'INTERNAL_ERROR', 'Não foi possível salvar o registro.');
  });
}

// Ficha arquivada também vale: o registro pode ser escrito ou consultado depois do fim do atendimento.
async function ownedPatient(client: Prisma.TransactionClient, professionalId: string, id: string) {
  const patient = await client.practicePatient.findFirst({ where: { id, professionalId }, select: { id: true } });
  if (!patient) throw patientUnavailable();
  return patient;
}

async function currentNote(tx: Prisma.TransactionClient, professionalId: string, noteId: string) {
  const note = await tx.practiceNote.findFirst({
    where: { noteId, supersededAt: null, practicePatient: { professionalId } },
    select: noteSelect,
  });
  if (!note) throw noteUnavailable();
  return note;
}

// O rascunho que não abre agora ainda pode ter volta (a chave que falta, uma cópia do banco). Até lá,
// ninguém grava por cima dele nem o apaga.
async function changeableDraft(tx: Prisma.TransactionClient, ring: KeyRing, professionalId: string, noteId: string, revision: number) {
  const current = await currentNote(tx, professionalId, noteId);
  if (current.voidedAt) throw voided();
  if (current.finalizedAt) throw finalized();
  if (current.revision !== revision) throw changed();
  if (readText(ring, professionalId, current) === null) throw unreadable();
  return current;
}

// Com consulta, o dia é o dela. A agenda só desmarca ou remarca antes do horário, então a consulta que
// já começou não muda mais.
async function noteDate(
  tx: Prisma.TransactionClient, practicePatientId: string, input: Pick<PracticeNoteInput, 'consultationId' | 'occurredOn'>, now: Date,
) {
  if (input.consultationId) {
    const consultation = await tx.practiceConsultation.findFirst({
      where: { id: input.consultationId, practicePatientId },
      select: { id: true, startsAt: true, cancelledAt: true },
    });
    if (!consultation) throw practiceUnavailable();
    if (consultation.cancelledAt || consultation.startsAt > now) {
      throw new AppError(409, 'PRACTICE_CONSULTATION_NOT_STARTED', 'Só dá para registrar uma consulta que já começou e não foi desmarcada.');
    }
    return { consultationId: consultation.id, occurredOn: dateOnlyToDate(todayInAppZone(consultation.startsAt)) };
  }
  const occurredOn = input.occurredOn!;
  if (occurredOn > todayInAppZone(now)) {
    throw new AppError(400, 'PRACTICE_NOTE_DATE_IN_FUTURE', 'Escolha uma data até hoje.');
  }
  return { consultationId: null, occurredOn: dateOnlyToDate(occurredOn) };
}

export async function listPracticeNotes(professionalId: string, practicePatientId: string, before?: string) {
  const ring = requireNoteKeys();
  const patient = await ownedPatient(prisma, professionalId, practicePatientId);
  const where = { practicePatientId: patient.id, supersededAt: null } satisfies Prisma.PracticeNoteWhereInput;
  const anchor = before ? await prisma.practiceNote.findFirst({
    where: { ...where, noteId: before }, select: { noteId: true, occurredOn: true, createdAt: true },
  }) : null;
  if (before && !anchor) throw new AppError(400, 'INVALID_CURSOR', 'Atualize a lista e tente de novo.');
  const rows = await prisma.practiceNote.findMany({
    where: {
      ...where,
      ...(anchor ? { OR: [
        { occurredOn: { lt: anchor.occurredOn } },
        { occurredOn: anchor.occurredOn, createdAt: { lt: anchor.createdAt } },
        { occurredOn: anchor.occurredOn, createdAt: anchor.createdAt, noteId: { lt: anchor.noteId } },
      ] } : {}),
    },
    orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }, { noteId: 'desc' }],
    take: PAGE_SIZE + 1,
    select: noteSelect,
  });
  const page = rows.slice(0, PAGE_SIZE);
  return {
    notes: page.map((row) => toPublicNote(row, readText(ring, professionalId, row))),
    next: rows.length > PAGE_SIZE ? page.at(-1)!.noteId : null,
  };
}

export async function getPracticeNote(professionalId: string, noteId: string) {
  const ring = requireNoteKeys();
  const [current, ...previous] = await prisma.practiceNote.findMany({
    where: { noteId, practicePatient: { professionalId } },
    orderBy: { version: 'desc' },
    select: noteSelect,
  });
  if (!current) throw noteUnavailable();
  return {
    ...toPublicNote(current, readText(ring, professionalId, current)),
    previousVersions: previous.map((row) => {
      const { version, kind, occurredOn, consultation, text, finalizedAt } = toPublicNote(row, readText(ring, professionalId, row));
      return { version, kind, occurredOn, consultation, text, finalizedAt };
    }),
  };
}

// Todo registro nasce rascunho. Finalizar é um segundo passo: se a resposta se perder no caminho e a
// pessoa tentar de novo, o que sobra é um rascunho a mais, que dá para apagar.
export function createPracticeNote(professionalId: string, practicePatientId: string, input: PracticeNoteInput) {
  const ring = requireNoteKeys();
  return noteWrite(professionalId, async (tx) => {
    const patient = await ownedPatient(tx, professionalId, practicePatientId);
    const date = await noteDate(tx, patient.id, input, new Date());
    const note = { noteId: randomUUID(), version: 1, practicePatientId: patient.id, kind: input.kind, finalizedAt: null };
    const row = await tx.practiceNote.create({
      data: { ...note, ...date, content: sealNote(ring, { professionalId, ...note }, input.text) },
      select: noteSelect,
    });
    return toSavedNote(ring, professionalId, row);
  });
}

export function savePracticeNoteDraft(professionalId: string, noteId: string, input: PracticeNoteDraft) {
  const ring = requireNoteKeys();
  return noteWrite(professionalId, async (tx) => {
    const current = await changeableDraft(tx, ring, professionalId, noteId, input.revision);
    const now = new Date();
    const date = await noteDate(tx, current.practicePatientId, input, now);
    const next = { kind: input.kind, finalizedAt: input.finalize ? now : null };
    const row = await tx.practiceNote.update({
      where: { noteId_version: { noteId: current.noteId, version: current.version } },
      data: {
        ...next,
        ...date,
        content: sealNote(ring, { professionalId, ...current, ...next }, input.text),
        revision: current.revision + 1,
      },
      select: noteSelect,
    });
    return toSavedNote(ring, professionalId, row);
  });
}

export function deletePracticeNoteDraft(professionalId: string, noteId: string, revision: number) {
  const ring = requireNoteKeys();
  return noteWrite(professionalId, async (tx) => {
    const current = await changeableDraft(tx, ring, professionalId, noteId, revision);
    await tx.practiceNote.delete({ where: { noteId_version: { noteId: current.noteId, version: current.version } } });
  });
}

// A correção é um registro completo e já nasce finalizada. A versão anterior fica guardada como estava.
export function correctPracticeNote(professionalId: string, noteId: string, input: PracticeNoteCorrection) {
  const ring = requireNoteKeys();
  return noteWrite(professionalId, async (tx) => {
    const current = await currentNote(tx, professionalId, noteId);
    if (current.voidedAt) throw voided();
    if (!current.finalizedAt) throw notFinal();
    if (current.version !== input.version) throw changed();
    if (current.version >= PRACTICE_NOTE_MAX_VERSIONS) throw tooManyVersions();
    const now = new Date();
    const date = await noteDate(tx, current.practicePatientId, input, now);
    const note = {
      noteId: current.noteId,
      version: current.version + 1,
      practicePatientId: current.practicePatientId,
      kind: input.kind,
      finalizedAt: now,
    };
    await tx.practiceNote.update({
      where: { noteId_version: { noteId: current.noteId, version: current.version } },
      data: { supersededAt: now },
    });
    const row = await tx.practiceNote.create({
      data: {
        ...note,
        ...date,
        content: sealNote(ring, { professionalId, ...note }, input.text),
        createdAt: current.createdAt,
      },
      select: noteSelect,
    });
    return toSavedNote(ring, professionalId, row);
  });
}

// Para o registro escrito na ficha errada, por exemplo. Repetir preserva a primeira data.
export function voidPracticeNote(professionalId: string, noteId: string, version: number) {
  return noteWrite(professionalId, async (tx) => {
    const current = await currentNote(tx, professionalId, noteId);
    if (!current.finalizedAt) throw notFinal();
    if (current.version !== version) throw changed();
    if (current.voidedAt) return;
    await tx.practiceNote.update({
      where: { noteId_version: { noteId: current.noteId, version: current.version } },
      data: { voidedAt: new Date() },
    });
  });
}

// Para o lembrete da Agenda: a consulta já tem registro? O anulado não conta, e um rascunho aberto
// aparece mesmo quando a mesma consulta já tem outro registro finalizado.
export async function withNoteStatus<T extends { id: string }>(professionalId: string, consultations: T[]) {
  const notes = await prisma.practiceNote.findMany({
    where: {
      consultationId: { in: consultations.map(({ id }) => id) },
      practicePatient: { professionalId },
      supersededAt: null,
      voidedAt: null,
    },
    select: { consultationId: true, finalizedAt: true },
  });
  const drafts = new Set(notes.filter(({ finalizedAt }) => !finalizedAt).map(({ consultationId }) => consultationId));
  const finals = new Set(notes.filter(({ finalizedAt }) => finalizedAt).map(({ consultationId }) => consultationId));
  return consultations.map((item) => ({
    ...item,
    noteStatus: drafts.has(item.id) ? 'DRAFT' : finals.has(item.id) ? 'FINAL' : 'NONE',
  }));
}
