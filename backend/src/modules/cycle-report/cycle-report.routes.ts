import { Router } from 'express';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { createRateLimit } from '../../middlewares/rate-limit.js';
import { cycleReportController } from './cycle-report.controller.js';

export function createCycleReportRoutes() {
  const router = Router();
  const controller = cycleReportController(false);
  router.get('/records/cycle-report', requireAuth, requirePatient, controller.options);
  router.get('/records/cycle-report/pdf', requireAuth, requirePatient, createRateLimit({ windowMinutes: 1, limit: 5, key: 'user' }), controller.download);
  return router;
}
