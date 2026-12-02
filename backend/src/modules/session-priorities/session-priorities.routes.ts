import { Router } from 'express';
import { createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { sessionPrioritiesController } from './session-priorities.controller.js';

export function createSessionPrioritiesRoutes() {
  const router = Router();
  const patient = [requireAuth, requirePatient];
  router.get('/session-priorities', ...patient, sessionPrioritiesController.own);
  router.put('/session-priorities', ...patient, createRecordWriteLimit(), sessionPrioritiesController.set);
  return router;
}
