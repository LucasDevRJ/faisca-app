import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { emptyBodySchema, phraseParamsSchema } from './favorite-phrases.schema.js';
import type { FavoritePhrasesService } from './favorite-phrases.service.js';

export function createFavoritePhrasesController(service: FavoritePhrasesService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(getAuthUser(req).id));
  };

  const add: RequestHandler = async (req, res) => {
    const { phraseId } = phraseParamsSchema.parse(req.params);
    emptyBodySchema.parse(req.body ?? {});
    res.json(await service.add(getAuthUser(req).id, phraseId));
  };

  const remove: RequestHandler = async (req, res) => {
    const { phraseId } = phraseParamsSchema.parse(req.params);
    emptyBodySchema.parse(req.body ?? {});
    res.json(await service.remove(getAuthUser(req).id, phraseId));
  };

  return { list, add, remove };
}
