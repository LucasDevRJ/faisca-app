import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { tipSeenSchema, tipsPreferenceSchema } from './tips.schema.js';
import type { TipsService } from './tips.service.js';

export function createTipsController(service: TipsService) {
  const state: RequestHandler = async (req, res) => {
    const data = await service.getState(getAuthUser(req));
    res.json(data);
  };

  const markSeen: RequestHandler = async (req, res) => {
    const { tipId } = tipSeenSchema.parse(req.body);
    const data = await service.markSeen(getAuthUser(req), tipId);
    res.json(data);
  };

  const setPreference: RequestHandler = async (req, res) => {
    const { disabled } = tipsPreferenceSchema.parse(req.body);
    const data = await service.setDisabled(getAuthUser(req).id, disabled);
    res.json(data);
  };

  return { state, markSeen, setPreference };
}
