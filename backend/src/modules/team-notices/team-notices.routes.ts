import { Router } from 'express';
import { createRateLimit, createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requireTeamSupport } from '../../middlewares/require-team-support.js';
import { requireTherapist } from '../../middlewares/require-therapist.js';
import { createTeamNoticesController } from './team-notices.controller.js';
import { createTeamNoticesService } from './team-notices.service.js';

// Mural da equipe do Faísca (DEC-154, #183/#400): avisos de mão única para todas as profissionais.
// Rotas da equipe ficam em /team/notices (exigem sessão + TEAM_SUPPORT_EMAILS + 2FA ativo) e nunca
// acessam dados clínicos de pacientes. Profissionais leem e marcam o próprio "já vi" em
// /therapist/team-notices (fora de /therapist/patients/...).
export function createTeamNoticesRoutes() {
  const controller = createTeamNoticesController(createTeamNoticesService());
  const router = Router();

  const team = [requireAuth, requireTeamSupport];
  const publishLimit = createRateLimit({ windowMinutes: 60, limit: 10, key: 'user' });
  const writeLimit = createRecordWriteLimit();
  router.get('/team/notices', ...team, controller.listForTeam);
  router.post('/team/notices', ...team, publishLimit, controller.create);
  router.patch('/team/notices/:id', ...team, writeLimit, controller.update);
  router.delete('/team/notices/:id', ...team, writeLimit, controller.remove);

  const therapist = [requireAuth, requireTherapist];
  router.get('/therapist/team-notices', ...therapist, controller.listForTherapist);
  router.put('/therapist/team-notices/seen', ...therapist, createRecordWriteLimit(), controller.markSeen);

  return router;
}
