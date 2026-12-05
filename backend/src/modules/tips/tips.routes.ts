import { Router } from 'express';
import { requireAuth } from '../../middlewares/require-auth.js';
import { createTipsController } from './tips.controller.js';
import { createTipsService } from './tips.service.js';

// Dicas discretas de recursos do app (DEC-163, issue #153).
// Contexto C (conta própria): só lê e grava as preferências e dicas vistas da conta autenticada.
export function createTipsRoutes(clock?: () => Date) {
  const controller = createTipsController(createTipsService(clock));
  const router = Router();

  router.get('/tips', requireAuth, controller.state);
  router.post('/tips/seen', requireAuth, controller.markSeen);
  router.put('/tips/preference', requireAuth, controller.setPreference);

  return router;
}
