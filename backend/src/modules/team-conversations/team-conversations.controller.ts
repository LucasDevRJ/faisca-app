import type { RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import type { RunAfterResponse } from '../../lib/background.js';
import { logger } from '../../lib/logger.js';
import { getAuthUser } from '../../middlewares/require-auth.js';
import {
  teamConversationPageSchema,
  teamConversationSeenSchema,
  teamReplyMessageSchema,
  therapistTeamMessageSchema,
} from './team-conversations.schema.js';
import type { TeamConversationsService } from './team-conversations.service.js';

function parseConversationId(input: unknown): string {
  const parsed = z.uuid().safeParse(input);
  if (!parsed.success) throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversa não encontrada.');
  return parsed.data;
}

export function createTeamConversationsController(
  service: TeamConversationsService,
  runAfterResponse: RunAfterResponse,
) {
  // ——— Profissional ———

  const getForTherapist: RequestHandler = async (req, res) => {
    const { before } = teamConversationPageSchema.parse(req.query);
    res.json(await service.getForTherapist(getAuthUser(req).id, before));
  };

  const unreadForTherapist: RequestHandler = async (req, res) => {
    res.json(await service.unreadForTherapist(getAuthUser(req).id));
  };

  const sendFromTherapist: RequestHandler = async (req, res) => {
    const therapistId = getAuthUser(req).id;
    const input = therapistTeamMessageSchema.parse(req.body);
    const result = await service.sendFromTherapist(therapistId, input);
    if (result.shouldNotifyTeam) {
      await runAfterResponse('team-conversation-support', () => service.notifyTeam(result.message.id)).catch(() =>
        logger.warn('Falha ao preparar aviso de mensagem para a equipe'),
      );
    }
    res.status(201).json({ conversationId: result.conversationId, message: result.message });
  };

  const markSeenByTherapist: RequestHandler = async (req, res) => {
    const { lastMessageId } = teamConversationSeenSchema.parse(req.body);
    await service.markSeenByTherapist(getAuthUser(req).id, lastMessageId);
    res.sendStatus(204);
  };

  const deleteByTherapist: RequestHandler = async (req, res) => {
    await service.deleteByTherapist(getAuthUser(req).id);
    res.sendStatus(204);
  };

  // ——— Equipe ———

  const listForTeam: RequestHandler = async (_req, res) => {
    res.json(await service.listForTeam());
  };

  const getForTeam: RequestHandler = async (req, res) => {
    const { before } = teamConversationPageSchema.parse(req.query);
    res.json(await service.getForTeam(parseConversationId(req.params.conversationId), before));
  };

  const replyFromTeam: RequestHandler = async (req, res) => {
    const teamUserId = getAuthUser(req).id;
    const conversationId = parseConversationId(req.params.conversationId);
    const input = teamReplyMessageSchema.parse(req.body);
    const result = await service.replyFromTeam(teamUserId, conversationId, input);
    await runAfterResponse('team-conversation-reply', () =>
      service.notifyTherapist(result.therapistId, result.message.id),
    ).catch(() => logger.warn('Falha ao preparar aviso de resposta da equipe'));
    res.status(201).json({ conversationId: result.conversationId, message: result.message });
  };

  const markSeenByTeam: RequestHandler = async (req, res) => {
    const { lastMessageId } = teamConversationSeenSchema.parse(req.body);
    await service.markSeenByTeam(parseConversationId(req.params.conversationId), lastMessageId);
    res.sendStatus(204);
  };

  return {
    getForTherapist,
    unreadForTherapist,
    sendFromTherapist,
    markSeenByTherapist,
    deleteByTherapist,
    listForTeam,
    getForTeam,
    replyFromTeam,
    markSeenByTeam,
  };
}
