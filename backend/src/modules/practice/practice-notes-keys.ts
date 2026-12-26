import { env } from '../../config/env.js';
import { textKeyId, UnknownTextKeyError, UnreadableTextError, type KeyRing } from '../../lib/encrypted-text.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { noteKeyRing, notesUnavailable, openNote, requireNoteKeys, sealNote, type NoteIdentity } from './practice-notes-crypto.js';

// Cuidado com as chaves dos registros de sessão (DEC-193): recusar a chave errada, conferir se todos os
// textos abrem, passar para a chave nova e avisar quando falta uma. Usado nas rotas, na subida da API e
// pelo script notes:keys. Nada aqui devolve ou registra texto: só ids e contagens.

const BATCH_SIZE = 200;

type Position = { noteId: string; version: number };
type StoredNote = { identity: NoteIdentity; content: string; updatedAt: Date };

// Avança pela chave da última linha lida, e não por um cursor: um rascunho apagado no meio do caminho
// não interrompe a passagem.
function readBatch(after: Position | null) {
  return prisma.practiceNote.findMany({
    where: after ? { OR: [{ noteId: { gt: after.noteId } }, { noteId: after.noteId, version: { gt: after.version } }] } : {},
    orderBy: [{ noteId: 'asc' }, { version: 'asc' }],
    take: BATCH_SIZE,
    select: {
      noteId: true, version: true, practicePatientId: true, kind: true, finalizedAt: true, content: true, updatedAt: true,
      practicePatient: { select: { professionalId: true } },
    },
  });
}

async function* storedNotes(): AsyncGenerator<StoredNote> {
  let last: Position | null = null;
  for (;;) {
    const rows = await readBatch(last);
    for (const { content, updatedAt, practicePatient, ...ids } of rows) {
      yield { identity: { ...ids, professionalId: practicePatient.professionalId }, content, updatedAt };
    }
    if (rows.length < BATCH_SIZE) return;
    last = rows.at(-1)!;
  }
}

type Failures = { missingKeys: Record<string, number>; unreadable: { noteId: string; version: number }[] };

// Abre o texto ou anota por que não abriu.
function tryOpen(ring: KeyRing, { identity, content }: StoredNote, failures: Failures): string | null {
  try {
    return openNote(ring, identity, content);
  } catch (error) {
    if (error instanceof UnknownTextKeyError) {
      failures.missingKeys[error.keyId] = (failures.missingKeys[error.keyId] ?? 0) + 1;
    } else if (error instanceof UnreadableTextError) {
      failures.unreadable.push({ noteId: identity.noteId, version: identity.version });
    } else {
      throw error;
    }
    return null;
  }
}

// Abre todos os textos, um a um, sem gravar nada.
export async function checkPracticeNotes(ring: KeyRing) {
  const result = { total: 0, opened: {} as Record<string, number>, missingKeys: {}, unreadable: [] } as
    { total: number; opened: Record<string, number> } & Failures;
  for await (const note of storedNotes()) {
    result.total += 1;
    if (tryOpen(ring, note, result) === null) continue;
    const keyId = textKeyId(note.content);
    result.opened[keyId] = (result.opened[keyId] ?? 0) + 1;
  }
  return result;
}

// Passa para a primeira chave do chaveiro o que foi cifrado com outra. O texto e as datas continuam os
// mesmos. Só troca a linha que ainda estiver como foi lida: se um rascunho mudou no meio, ele conta em
// "changed" e é só rodar de novo.
// newKeyId é o id que a pessoa anotou junto das cópias da chave nova. Uma chave errada na frente da lista
// passaria todos os textos para uma chave que ninguém guardou.
export async function reencryptPracticeNotes(ring: KeyRing, newKeyId: string) {
  if (ring.active.id !== newKeyId) {
    throw new Error(`A primeira chave da lista tem o id ${ring.active.id}, e não ${newKeyId}. Nada foi trocado.`);
  }
  const result = { total: 0, updated: 0, changed: 0, missingKeys: {}, unreadable: [] } as
    { total: number; updated: number; changed: number } & Failures;
  for await (const note of storedNotes()) {
    result.total += 1;
    if (textKeyId(note.content) === ring.active.id) continue;
    const text = tryOpen(ring, note, result);
    if (text === null) continue;
    const { noteId, version } = note.identity;
    const { count } = await prisma.practiceNote.updateMany({
      where: { noteId, version, content: note.content },
      data: { content: sealNote(ring, note.identity, text), updatedAt: note.updatedAt },
    });
    if (count === 1) result.updated += 1;
    else result.changed += 1;
  }
  return result;
}

// Antes de cada pedido da área. Uma chave trocada por engano passa no formato, e a API gravaria textos
// que se perderiam quando a chave certa voltasse. Por isso, se já há registros e nenhum deles usa uma
// chave do chaveiro, a área para. Um registro sozinho com chave desconhecida não fecha a área.
export async function ensureNoteKeys(): Promise<void> {
  const keyIds = [...requireNoteKeys().byId.keys()];
  const [stored] = await prisma.$queryRaw<{ hasNotes: boolean; matches: boolean }[]>`
    SELECT EXISTS (SELECT 1 FROM "PracticeNote") AS "hasNotes",
      EXISTS (SELECT 1 FROM "PracticeNote" WHERE split_part("content", '.', 2) = ANY(${keyIds}::text[])) AS "matches"
  `;
  if (stored!.hasNotes && !stored!.matches) {
    logger.error({ keyIds }, 'A PRACTICE_NOTES_KEYS não é a chave dos registros de sessão do banco: a área fica fechada até a certa voltar');
    throw notesUnavailable();
  }
}

// Na subida da API: falta a chave de algum texto já gravado? Só conta, sem abrir nada.
export async function reportPracticeNoteKeys() {
  const ring = noteKeyRing();
  const used = await prisma.$queryRaw<{ keyId: string; count: number }[]>`
    SELECT split_part("content", '.', 2) AS "keyId", count(*)::int AS "count" FROM "PracticeNote" GROUP BY 1
  `;
  const missing = used.filter(({ keyId }) => !ring?.byId.has(keyId));
  if (missing.length > 0) {
    logger.error({ activeKeyId: ring?.active.id ?? null, missing }, 'Faltam chaves de registros de sessão em PRACTICE_NOTES_KEYS: esses textos não abrem até elas voltarem');
  } else if (!ring && env.PRACTICE_NOTES_EMAILS.trim()) {
    logger.error('Registros de sessão abertos sem PRACTICE_NOTES_KEYS: a área responde 503 até a chave ser cadastrada');
  } else if (ring) {
    logger.info({ activeKeyId: ring.active.id }, 'Chaves dos registros de sessão conferidas');
  }
}
