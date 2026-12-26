import type { Request, RequestHandler } from 'express';
import { AppError } from '../../errors/app-error.js';
import { clearNotesCookie, NOTES_COOKIE, setNotesCookie } from '../../lib/session.js';
import { getAuthSession } from '../../middlewares/require-auth.js';
import {
  lockNotes, NOTES_ACCESS_MS, notesAccessState, renewNotesAccess, unlockNotes,
} from './practice-notes-access.service.js';
import { practiceNotesPassword } from './practice-notes.schema.js';

function notesToken(req: Request): string | null {
  const token: unknown = req.cookies?.[NOTES_COOKIE];
  return typeof token === 'string' ? token : null;
}

const currentState = (req: Request) => notesAccessState(getAuthSession(req), notesToken(req));

export const requireUnlockedNotes: RequestHandler = async (req, _res, next) => {
  if (!(await currentState(req)).unlocked) {
    throw new AppError(403, 'PRACTICE_NOTES_LOCKED', 'Digite a senha da sua conta para abrir os registros de sessão.');
  }
  next();
};

export const showNotesAccess: RequestHandler = async (req, res) => {
  res.json(await currentState(req));
};

// A tela avisa quando a psicóloga toca, rola ou escreve. Só isso conta como uso: as buscas não contam, porque
// o app também busca sozinho, e um computador esquecido aberto nunca trancaria.
export const renewNotes: RequestHandler = async (req, _res, next) => {
  await renewNotesAccess(getAuthSession(req), notesToken(req));
  next();
};

export const unlockNotesAccess: RequestHandler = async (req, res) => {
  const session = getAuthSession(req);
  const token = await unlockNotes(session, practiceNotesPassword.parse(req.body).password);
  setNotesCookie(res, token, NOTES_ACCESS_MS);
  res.json(await notesAccessState(session, token));
};

// Trancar tira o cookie antes de qualquer consulta: com o banco fora do ar, este aparelho fecha do mesmo jeito.
export const dropNotesCookie: RequestHandler = (_req, res, next) => {
  clearNotesCookie(res);
  next();
};

export const lockNotesAccess: RequestHandler = async (req, res) => {
  await lockNotes(getAuthSession(req));
  res.sendStatus(204);
};
