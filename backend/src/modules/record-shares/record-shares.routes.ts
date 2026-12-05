import { Router } from 'express';
import { createRateLimit } from '../../middlewares/rate-limit.js';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { requireTherapist } from '../../middlewares/require-therapist.js';
import { createRecordSharesController } from './record-shares.controller.js';
import { createRecordSharesService } from './record-shares.service.js';

export function createRecordSharesRoutes() {
  const router = Router();
  const controller = createRecordSharesController(createRecordSharesService());
  const limit = createRateLimit({ key: 'user', limit: 30, windowMinutes: 1 });
  router.get('/record-shares/recipients', requireAuth, requirePatient, limit, controller.recipients);
  router.post('/record-shares', requireAuth, requirePatient, limit, controller.create);
  // DEC-163: resolve a referência recebida fora do Faísca antes de saber o id do paciente.
  router.get('/record-shares/:id', requireAuth, requireTherapist, limit, controller.resolve);
  return router;
}
