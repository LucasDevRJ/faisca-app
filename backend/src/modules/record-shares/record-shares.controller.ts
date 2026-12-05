import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { createRecordShareSchema, recordShareIdSchema, shareRecordSchema } from './record-shares.schema.js';
import type { RecordSharesService } from './record-shares.service.js';

export function createRecordSharesController(service: RecordSharesService) {
  const recipients: RequestHandler = async (req, res) => {
    res.json({ recipients: await service.recipients(getAuthUser(req).id, shareRecordSchema.parse(req.query)) });
  };
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await service.create(getAuthUser(req).id, createRecordShareSchema.parse(req.body)));
  };
  const resolve: RequestHandler = async (req, res) => {
    res.json(await service.resolve(getAuthUser(req).id, recordShareIdSchema.parse(req.params.id)));
  };
  return { recipients, create, resolve };
}
