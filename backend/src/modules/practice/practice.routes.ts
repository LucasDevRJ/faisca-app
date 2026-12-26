import { Router, type RequestHandler } from 'express';
import { AppError } from '../../errors/app-error.js';
import { createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { getAuthUser, requireAuth } from '../../middlewares/require-auth.js';
import { recordPracticePrivacyAcceptance, showPracticePrivacy } from './practice.controller.js';
import {
  archivePatient, createPatient, getPatient, linkPatient, listLinks, listPatients, updatePatient,
} from './practice-patients.controller.js';
import { hasPracticePrivacyAcceptance } from './practice.service.js';
import { hasPracticeNotes, isPracticeInvited } from './practice-invitation.js';
import { cancelConsultation, createConsultations, listConsultations, rescheduleConsultation } from './practice-agenda.controller.js';
import { saveCharge, showFinance, showFinanceYear } from './practice-finance.controller.js';
import {
  dropNotesCookie, lockNotesAccess, renewNotes, requireUnlockedNotes, showNotesAccess, unlockNotesAccess,
} from './practice-notes-access.controller.js';
import { ensureNoteKeys } from './practice-notes-keys.js';
import { correctNote, createNote, deleteNoteDraft, getNote, listNotes, saveNoteDraft, voidNote } from './practice-notes.controller.js';

const requirePracticeInvitation: RequestHandler = (req, _res, next) => {
  const account = getAuthUser(req);
  if (!isPracticeInvited(account)) {
    throw new AppError(403, 'FORBIDDEN', 'Você não tem acesso ao Consultório.');
  }
  if (!account.twoFactorEmail && account.totpEnabledAt === null) {
    throw new AppError(403, 'PRACTICE_TWO_FACTOR_REQUIRED', 'Ative a verificação em duas etapas em Conta para usar o Consultório.');
  }
  next();
};

const requirePracticePrivacyAcceptance: RequestHandler = async (req, _res, next) => {
  if (!await hasPracticePrivacyAcceptance(getAuthUser(req))) {
    throw new AppError(403, 'PRACTICE_PRIVACY_REQUIRED', 'Leia e aceite o aviso de privacidade do Consultório para continuar.');
  }
  next();
};

// Registros de sessão (DEC-193): só psicólogas com a área aberta. Sem a chave certa, a área inteira para.
const requireNotesArea: RequestHandler = async (req, _res, next) => {
  if (!hasPracticeNotes(getAuthUser(req))) {
    throw new AppError(403, 'FORBIDDEN', 'Você não tem acesso aos registros de sessão.');
  }
  await ensureNoteKeys();
  next();
};

// Toda rota que entrega ou grava registro usa as duas: a área e a senha digitada neste aparelho (DEC-196).
const requirePracticeNotes = [requireNotesArea, requireUnlockedNotes];

// DEC-170: política do próprio Consultório, aplicada antes de qualquer recurso da profissional.
export function createPracticeRoutes(passwordCheckLimits: RequestHandler[]) {
  const router = Router();
  router.delete('/notes-access', dropNotesCookie);
  router.use(requireAuth, requirePracticeInvitation);
  router.get('/privacy', showPracticePrivacy);
  router.put('/privacy', createRecordWriteLimit(), recordPracticePrivacyAcceptance);

  router.use(requirePracticePrivacyAcceptance);
  router.get('/access', (_req, res) => res.sendStatus(204));
  const writeLimit = createRecordWriteLimit();
  router.get('/patients', listPatients);
  router.post('/patients', writeLimit, createPatient);
  router.get('/patients/:id', getPatient);
  router.patch('/patients/:id', writeLimit, updatePatient);
  router.put('/patients/:id/archive', writeLimit, archivePatient);
  router.put('/patients/:id/link', writeLimit, linkPatient);
  router.get('/links', listLinks);
  router.get('/consultations', listConsultations);
  router.post('/consultations', writeLimit, createConsultations);
  router.patch('/consultations/:id', writeLimit, rescheduleConsultation);
  router.put('/consultations/:id/cancel', writeLimit, cancelConsultation);
  // Financeiro (DEC-177): só da dona da sessão; o paciente não vê nada disso.
  router.get('/finance', showFinance);
  router.get('/finance/year', showFinanceYear);
  router.put('/finance/consultations/:id', writeLimit, saveCharge);
  // A senha de novo antes dos registros (DEC-196). Trancar funciona até sem a chave ou com a área fechada.
  router.delete('/notes-access', lockNotesAccess);
  router.use('/notes-access', requireNotesArea);
  router.get('/notes-access', showNotesAccess);
  router.post('/notes-access', writeLimit, ...passwordCheckLimits, unlockNotesAccess);
  router.put('/notes-access', writeLimit, renewNotes, showNotesAccess);
  // Registros de sessão (DEC-193): finalizado não se edita nem se apaga; corrige-se com outra versão.
  // Uma rota nova nesses endereços, abaixo desta guarda, já nasce trancada.
  router.use(['/patients/:id/notes', '/notes'], requirePracticeNotes);
  router.get('/patients/:id/notes', listNotes);
  router.post('/patients/:id/notes', writeLimit, createNote);
  router.get('/notes/:noteId', getNote);
  router.put('/notes/:noteId', writeLimit, saveNoteDraft);
  router.delete('/notes/:noteId', writeLimit, deleteNoteDraft);
  router.post('/notes/:noteId/corrections', writeLimit, correctNote);
  router.put('/notes/:noteId/void', writeLimit, voidNote);
  return router;
}
