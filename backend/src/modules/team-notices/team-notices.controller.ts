import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { teamNoticeBodySchema, teamNoticeIdSchema, teamNoticesSeenSchema } from './team-notices.schema.js';
import type { TeamNoticesService } from './team-notices.service.js';

// Mural da equipe do Faísca (DEC-154). O id da conta sai sempre da sessão, nunca do corpo.
export function createTeamNoticesController(service: TeamNoticesService) {
  const listForTeam: RequestHandler = async (_req, res) => {
    res.json(await service.listForTeam());
  };

  const create: RequestHandler = async (req, res) => {
    const input = teamNoticeBodySchema.parse(req.body);
    res.status(201).json(await service.create(getAuthUser(req).id, input));
  };

  const update: RequestHandler = async (req, res) => {
    const { id } = teamNoticeIdSchema.parse(req.params);
    const input = teamNoticeBodySchema.parse(req.body);
    res.json(await service.update(getAuthUser(req).id, id, input));
  };

  const remove: RequestHandler = async (req, res) => {
    const { id } = teamNoticeIdSchema.parse(req.params);
    await service.remove(getAuthUser(req).id, id);
    res.status(204).end();
  };

  const listForTherapist: RequestHandler = async (req, res) => {
    res.json(await service.listForTherapist(getAuthUser(req).id));
  };

  const markSeen: RequestHandler = async (req, res) => {
    const { ids } = teamNoticesSeenSchema.parse(req.body);
    res.json(await service.markSeen(getAuthUser(req).id, ids));
  };

  return { listForTeam, create, update, remove, listForTherapist, markSeen };
}
