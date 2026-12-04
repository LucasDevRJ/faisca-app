import { Router } from 'express';
import type { RunAfterResponse } from '../../lib/background.js';
import type { Mailer } from '../../lib/mailer.js';
import type { PushSender } from '../../lib/web-push.js';
import { createRateLimit, createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requirePrivacy } from '../../middlewares/require-privacy.js';
import { requireTeamSupport } from '../../middlewares/require-team-support.js';
import { requireTherapist } from '../../middlewares/require-therapist.js';
import { createTeamConversationsController } from './team-conversations.controller.js';
import { createTeamConversationsService } from './team-conversations.service.js';

// Conversa dentro do app entre profissional e equipe do Faísca (DEC-156, #183/#410).
// Profissional acessa apenas a própria conversa (exige perfil therapist + aceite teamSupport 2026-12.2).
// Equipe acessa /team/conversations (exige TEAM_SUPPORT_EMAILS + 2FA ativo) e nunca acessa dados
// clínicos de pacientes (Regra 1).
export function createTeamConversationsRoutes(
  mailer: Mailer,
  pushSender: PushSender,
  runAfterResponse: RunAfterResponse,
) {
  const controller = createTeamConversationsController(
    createTeamConversationsService(mailer, pushSender),
    runAfterResponse,
  );
  const router = Router();
  const readLimit = createRateLimit({ windowMinutes: 1, limit: 120, key: 'user' });
  const writeLimit = createRecordWriteLimit();
  // Teto horário para envios da profissional, além do limite por minuto (revisor-seguranca).
  const therapistSendHourlyLimit = createRateLimit({ windowMinutes: 60, limit: 30, key: 'user' });

  const therapist = [requireAuth, requireTherapist, requirePrivacy('teamSupport')];
  router.get('/therapist/team-conversation', ...therapist, readLimit, controller.getForTherapist);
  router.get('/therapist/team-conversation/unread', ...therapist, readLimit, controller.unreadForTherapist);
  router.post(
    '/therapist/team-conversation/messages',
    ...therapist,
    writeLimit,
    therapistSendHourlyLimit,
    controller.sendFromTherapist,
  );
  router.put('/therapist/team-conversation/seen', ...therapist, writeLimit, controller.markSeenByTherapist);
  router.delete('/therapist/team-conversation', ...therapist, writeLimit, controller.deleteByTherapist);

  const team = [requireAuth, requireTeamSupport];
  router.get('/team/conversations', ...team, readLimit, controller.listForTeam);
  router.get('/team/conversations/:conversationId', ...team, readLimit, controller.getForTeam);
  router.post('/team/conversations/:conversationId/messages', ...team, writeLimit, controller.replyFromTeam);
  router.put('/team/conversations/:conversationId/seen', ...team, writeLimit, controller.markSeenByTeam);

  return router;
}
