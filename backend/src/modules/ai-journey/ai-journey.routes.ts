import { Router } from 'express';
import { createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { createAiJourneyController } from './ai-journey.controller.js';
import { journeyCsrfToken, requireJourneyCsrf } from './ai-journey.csrf.js';
import { createAiJourneyService, type AiJourneyOptions } from './ai-journey.service.js';

// Minha jornada com IA (DEC-173): rotas exclusivamente do paciente (sempre req.user.id).
// Sem requirePrivacy na rota para permitir ler o estado e desligar o consentimento sempre;
// ligar e gerar conferem o aceite da área aiJourney no service.
export function createAiJourneyRoutes(options: AiJourneyOptions) {
  const controller = createAiJourneyController(createAiJourneyService(options));
  const router = Router();
  router.get('/ai-journey/csrf', requireAuth, requirePatient, journeyCsrfToken);
  router.get('/ai-journey', requireAuth, requirePatient, controller.getState);
  router.put(
    '/ai-journey/consent',
    requireAuth,
    requirePatient,
    requireJourneyCsrf,
    createRecordWriteLimit(),
    controller.setConsent,
  );
  router.put(
    '/ai-journey/share',
    requireAuth,
    requirePatient,
    requireJourneyCsrf,
    createRecordWriteLimit(),
    controller.setShare,
  );
  router.post(
    '/ai-journey/generate',
    requireAuth,
    requirePatient,
    requireJourneyCsrf,
    createRecordWriteLimit(),
    controller.generate,
  );
  return router;
}
