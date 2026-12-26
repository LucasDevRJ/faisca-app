import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import type { PracticeNote, PracticeNoteKind } from '../../generated/prisma/client.js';
import { decryptText, encryptText, parseKeyRing, type KeyRing } from '../../lib/encrypted-text.js';

// Único lugar em que o texto dos registros de sessão é cifrado e aberto (DEC-193).
const PURPOSE = 'registro-de-sessao';

// Códigos só da cifra: se um tipo mudar de nome no banco, o código dele aqui continua o mesmo.
const KIND_CODES: Record<PracticeNoteKind, string> = {
  DEMANDA: 'demanda',
  EVOLUCAO: 'evolucao',
  ENCERRAMENTO: 'encerramento',
  RESERVADO: 'reservado',
};

// A que registro o texto pertence. Tudo isto entra na cifra, então um texto que saiu do lugar no banco
// não abre: nem em outra profissional, ficha, registro ou versão, nem um rascunho antigo no lugar do
// texto finalizado, nem um reservado com outro tipo (que iria para a cópia do paciente).
// A data e a anulação ficam de fora: quem mexe nelas direto no banco não é acusado aqui.
export type NoteIdentity = { professionalId: string }
  & Pick<PracticeNote, 'practicePatientId' | 'noteId' | 'version' | 'kind' | 'finalizedAt'>;

function context({ professionalId, practicePatientId, noteId, version, kind, finalizedAt }: NoteIdentity) {
  return [professionalId, practicePatientId, noteId, String(version), finalizedAt ? 'final' : 'rascunho', KIND_CODES[kind]];
}

export function noteKeyRing(): KeyRing | null {
  return env.PRACTICE_NOTES_KEYS ? parseKeyRing(env.PRACTICE_NOTES_KEYS) : null;
}

export function notesUnavailable() {
  return new AppError(
    503,
    'PRACTICE_NOTES_UNAVAILABLE',
    'Os registros de sessão estão indisponíveis agora. O que você já salvou continua guardado. Tente de novo mais tarde.',
  );
}

// Sem chave, a área para: nunca grava texto aberto.
export function requireNoteKeys(): KeyRing {
  const ring = noteKeyRing();
  if (!ring) throw notesUnavailable();
  return ring;
}

export function sealNote(ring: KeyRing, identity: NoteIdentity, text: string): string {
  return encryptText(ring, PURPOSE, context(identity), text);
}

export function openNote(ring: KeyRing, identity: NoteIdentity, content: string): string {
  return decryptText(ring, PURPOSE, context(identity), content);
}
