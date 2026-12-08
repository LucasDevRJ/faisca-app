import { Router, type RequestHandler } from 'express';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import { createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { getAuthUser, requireAuth } from '../../middlewares/require-auth.js';
import { recordPracticePrivacyAcceptance, showPracticePrivacy } from './practice.controller.js';
import { hasPracticePrivacyAcceptance } from './practice.service.js';

const requirePracticeInvitation: RequestHandler = (req, _res, next) => {
  const account = getAuthUser(req);
  const invited = env.PRACTICE_ACCESS_EMAILS.split(',').some((email) =>
    email.trim().toLowerCase() === account.email.trim().toLowerCase(),
  );
  const eligibleProfile = account.hasTherapistProfile &&
    (account.professionalKind === 'PSICOLOGIA' || account.professionalKind === 'PSIQUIATRIA');

  if (!eligibleProfile || !invited) {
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

// DEC-168: política do próprio Consultório, aplicada antes de qualquer recurso da profissional.
export function createPracticeRoutes() {
  const router = Router();
  router.use(requireAuth, requirePracticeInvitation);
  router.get('/privacy', showPracticePrivacy);
  router.put('/privacy', createRecordWriteLimit(), recordPracticePrivacyAcceptance);

  router.use(requirePracticePrivacyAcceptance);
  router.get('/access', (_req, res) => res.sendStatus(204));
  return router;
}
