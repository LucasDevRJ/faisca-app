import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { getPatientLink } from '../../middlewares/require-patient-access.js';
import { priorityBodySchema, priorityQuerySchema } from './session-priorities.schema.js';
import { sessionPriorities } from './session-priorities.service.js';

const own: RequestHandler = async (req, res) => {
  const user = getAuthUser(req);
  res.json(await sessionPriorities.list(user.id, { privacyVersion: user.privacyVersion }, priorityQuerySchema.parse(req.query)));
};

const therapist: RequestHandler = async (req, res) => {
  const user = getAuthUser(req);
  const viewer = { therapistId: user.id, privacyVersion: user.privacyVersion, link: getPatientLink(res) };
  res.json(await sessionPriorities.list(String(req.params.patientId), viewer, priorityQuerySchema.parse(req.query)));
};

const set: RequestHandler = async (req, res) => {
  const user = getAuthUser(req);
  await sessionPriorities.set(user.id, user.privacyVersion, priorityBodySchema.parse(req.body));
  res.status(204).end();
};

export const sessionPrioritiesController = { own, therapist, set };
