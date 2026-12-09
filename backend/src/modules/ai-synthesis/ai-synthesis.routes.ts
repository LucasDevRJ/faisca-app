import { Router } from 'express';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { createAiSynthesisController } from './ai-synthesis.controller.js';
import { createAiSynthesisService } from './ai-synthesis.service.js';

// Síntese do período com IA (DEC-152), lado do paciente: o consentimento, por vínculo. Sem o
// requirePrivacy na rota, para desligar valer sempre; ligar confere o aceite no service.
// A leitura da psicóloga fica no therapist.routes.ts, dentro do prefixo só de leitura.
export function createAiSynthesisRoutes(enabled: boolean) {
  const controller = createAiSynthesisController(createAiSynthesisService(enabled));
  const router = Router();
  router.put('/link/:linkId/ai-synthesis', requireAuth, requirePatient, createRecordWriteLimit(), controller.setConsent);
  router.get('/ai-synthesis', requireAuth, requirePatient, controller.listForPatient);
  return router;
}
