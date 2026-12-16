import { Router, type RequestHandler } from 'express';
import { AppError } from '../../errors/app-error.js';
import { createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { getAuthUser, requireAuth } from '../../middlewares/require-auth.js';
import { recordPracticePrivacyAcceptance, showPracticePrivacy } from './practice.controller.js';
import {
  archivePatient, createPatient, getPatient, linkPatient, listLinks, listPatients, updatePatient,
} from './practice-patients.controller.js';
import { hasPracticePrivacyAcceptance } from './practice.service.js';
import { isPracticeInvited } from './practice-invitation.js';
import { cancelConsultation, createConsultations, listConsultations, rescheduleConsultation } from './practice-agenda.controller.js';
import { saveCharge, showFinance, showFinanceYear } from './practice-finance.controller.js';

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
  if (!await hasPracticePrivacyAcceptance(getAuthUser(req).id)) {
    throw new AppError(403, 'PRACTICE_PRIVACY_REQUIRED', 'Leia e aceite o aviso de privacidade do Consultório para continuar.');
  }
  next();
};

// DEC-170: política do próprio Consultório, aplicada antes de qualquer recurso da profissional.
export function createPracticeRoutes() {
  const router = Router();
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
  return router;
}
