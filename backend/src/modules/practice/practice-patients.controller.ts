import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import {
  practicePatientIdSchema, practicePatientLinkSchema, practicePatientSchema, practicePatientUpdateSchema,
} from './practice-patients.schema.js';
import {
  archivePracticePatient, createPracticePatient, getPracticePatient, listPracticeLinks, listPracticePatients,
  setPracticePatientLink, updatePracticePatient,
} from './practice-patients.service.js';

const owner = (req: Request) => getAuthUser(req).id;
const patientId = (req: Request) => practicePatientIdSchema.parse(req.params.id);

export const listPatients: RequestHandler = async (req, res) => {
  res.json({ patients: await listPracticePatients(owner(req)) });
};

export const getPatient: RequestHandler = async (req, res) => {
  res.json(await getPracticePatient(owner(req), patientId(req)));
};

export const createPatient: RequestHandler = async (req, res) => {
  res.status(201).json(await createPracticePatient(owner(req), practicePatientSchema.parse(req.body)));
};

export const updatePatient: RequestHandler = async (req, res) => {
  await updatePracticePatient(owner(req), patientId(req), practicePatientUpdateSchema.parse(req.body));
  res.sendStatus(204);
};

export const archivePatient: RequestHandler = async (req, res) => {
  await archivePracticePatient(owner(req), patientId(req));
  res.sendStatus(204);
};

export const listLinks: RequestHandler = async (req, res) => {
  res.json({ links: await listPracticeLinks(owner(req)) });
};

export const linkPatient: RequestHandler = async (req, res) => {
  const { linkId } = practicePatientLinkSchema.parse(req.body);
  await setPracticePatientLink(owner(req), patientId(req), linkId);
  res.sendStatus(204);
};
