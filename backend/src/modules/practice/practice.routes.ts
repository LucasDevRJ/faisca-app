import { Router, type RequestHandler } from 'express';
import { AppError } from '../../errors/app-error.js';
import type { RunAfterResponse } from '../../lib/background.js';
import type { Mailer } from '../../lib/mailer.js';
import { createRateLimit, createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { getAuthUser, requireAuth } from '../../middlewares/require-auth.js';
import type { PasswordCheck } from '../auth/password-check.js';
import { recordPracticePrivacyAcceptance, showPracticePrivacy } from './practice.controller.js';
import {
  archivePatient, createPatient, getPatient, linkPatient, listLinks, listNotePatients, listPatients, reactivatePatient,
  updatePatient,
} from './practice-patients.controller.js';
import { hasPracticePrivacyAcceptance, practicePrivacyRequired } from './practice.service.js';
import { assertPracticeTwoFactor, hasPracticeNotes, isPracticeInvited } from './practice-invitation.js';
import { cancelConsultation, createConsultations, listConsultations, rescheduleConsultation } from './practice-agenda.controller.js';
import { saveCharge, showFinance, showFinanceYear } from './practice-finance.controller.js';
import {
  dropNotesCookie, lockNotesAccess, renewNotes, requireUnlockedNotes, showNotesAccess, unlockNotesAccess,
} from './practice-notes-access.controller.js';
import { ensureNoteKeys } from './practice-notes-keys.js';
import { downloadNotesPdf, showNotesSummary } from './practice-notes-pdf.controller.js';
import { assertNotesReader } from './practice-notes-reader.js';
import { correctNote, createNote, deleteNoteDraft, getNote, listNotes, saveNoteDraft, voidNote } from './practice-notes.controller.js';

const requirePracticeInvitation: RequestHandler = (req, _res, next) => {
  const account = getAuthUser(req);
  if (!isPracticeInvited(account)) {
    throw new AppError(403, 'FORBIDDEN', 'Você não tem acesso ao Consultório.');
  }
  assertPracticeTwoFactor(account);
  next();
};

const requirePracticePrivacyAcceptance: RequestHandler = async (req, _res, next) => {
  if (!await hasPracticePrivacyAcceptance(getAuthUser(req))) throw practicePrivacyRequired();
  next();
};

const requireNotesReader: RequestHandler = async (req, _res, next) => {
  await assertNotesReader(getAuthUser(req));
  next();
};

// Escrever registros de sessão (DEC-193): só psicólogas com a área aberta. Sem a chave certa, a área inteira para.
const requireNotesArea: RequestHandler = async (req, _res, next) => {
  if (!hasPracticeNotes(getAuthUser(req))) {
    throw new AppError(403, 'FORBIDDEN', 'Você não tem acesso aos registros de sessão.');
  }
  await ensureNoteKeys();
  next();
};

type PracticeDependencies = { mailer: Mailer; runAfterResponse: RunAfterResponse; passwordCheck: PasswordCheck };

// DEC-170: política do próprio Consultório, aplicada antes de qualquer recurso da profissional.
export function createPracticeRoutes({ mailer, runAfterResponse, passwordCheck }: PracticeDependencies) {
  const router = Router();
  const writeLimit = createRecordWriteLimit();
  // Trancar os registros de sessão pede só a sessão: funciona sem a chave, sem a área e sem o convite.
  router.delete('/notes-access', dropNotesCookie);
  router.use(requireAuth);
  router.delete('/notes-access', lockNotesAccess);

  // Ler e baixar registros de sessão: as únicas rotas que também atendem quem perdeu o convite (DEC-201). A
  // senha vem de novo em cada aparelho (DEC-196), e outra vez a cada PDF.
  router.get('/notes-access', requireNotesReader, showNotesAccess);
  router.post('/notes-access', requireNotesReader, writeLimit, ...passwordCheck.limits, unlockNotesAccess(passwordCheck));
  router.put('/notes-access', requireNotesReader, writeLimit, renewNotes, showNotesAccess);
  const readsNotes = [requireNotesReader, requireUnlockedNotes];
  router.get('/notes/patients', readsNotes, listNotePatients);
  router.get('/notes/:noteId', readsNotes, getNote);
  router.get('/patients/:id/notes', readsNotes, listNotes);
  router.get('/patients/:id/notes/summary', readsNotes, showNotesSummary);
  router.post(
    '/patients/:id/notes/pdf', readsNotes, createRateLimit({ windowMinutes: 1, limit: 5, key: 'user' }), ...passwordCheck.limits,
    downloadNotesPdf(mailer, runAfterResponse, passwordCheck),
  );

  router.use(requirePracticeInvitation);
  router.get('/privacy', showPracticePrivacy);
  router.put('/privacy', createRecordWriteLimit(), recordPracticePrivacyAcceptance);

  router.use(requirePracticePrivacyAcceptance);
  router.get('/access', (_req, res) => res.sendStatus(204));
  router.get('/patients', listPatients);
  router.post('/patients', writeLimit, createPatient);
  router.get('/patients/:id', getPatient);
  router.patch('/patients/:id', writeLimit, updatePatient);
  router.put('/patients/:id/archive', writeLimit, archivePatient);
  router.delete('/patients/:id/archive', writeLimit, reactivatePatient);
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
  // Escrever registros de sessão (DEC-193): finalizado não se edita nem se apaga; corrige-se com outra versão.
  // Uma rota nova nesses endereços, abaixo desta guarda, já nasce trancada: pede a área e a senha.
  router.use(['/patients/:id/notes', '/notes'], requireNotesArea, requireUnlockedNotes);
  router.post('/patients/:id/notes', writeLimit, createNote);
  router.put('/notes/:noteId', writeLimit, saveNoteDraft);
  router.delete('/notes/:noteId', writeLimit, deleteNoteDraft);
  router.post('/notes/:noteId/corrections', writeLimit, correctNote);
  router.put('/notes/:noteId/void', writeLimit, voidNote);
  return router;
}
