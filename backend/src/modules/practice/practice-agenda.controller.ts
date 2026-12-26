import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { AppError } from '../../errors/app-error.js';
import { coversArea } from '../auth/privacy.js';
import {
  cancelPracticeConsultation, movePracticeConsultation, newPracticeConsultation, practiceAgendaQuery,
  practiceConsultationParams, practiceInvitationResponse,
} from './practice-agenda.schema.js';
import {
  cancelPracticeAppointment, listPracticeConsultations, movePracticeAppointment, schedulePracticeConsultations,
} from './practice-agenda.service.js';
import { hasPracticeNotes } from './practice-invitation.js';
import { listPatientConsultationInvites, respondToPracticeInvitation } from './practice-invitations.service.js';
import { withNoteStatus } from './practice-notes.service.js';

const id = (req: Request) => practiceConsultationParams.parse(req.params).id;
const ownUserId = (req: Request) => getAuthUser(req).id;

export const listConsultations: RequestHandler = async (req, res) => {
  const account = getAuthUser(req);
  const consultations = await listPracticeConsultations(account.id, practiceAgendaQuery.parse(req.query));
  // Só quem escreve registros de sessão recebe a situação deles (DEC-193).
  res.json({ consultations: hasPracticeNotes(account) ? await withNoteStatus(account.id, consultations) : consultations });
};

export const createConsultations: RequestHandler = async (req, res) => {
  res.status(201).json(await schedulePracticeConsultations(ownUserId(req), newPracticeConsultation.parse(req.body)));
};

export const rescheduleConsultation: RequestHandler = async (req, res) => {
  await movePracticeAppointment(ownUserId(req), id(req), movePracticeConsultation.parse(req.body));
  res.sendStatus(204);
};

export const cancelConsultation: RequestHandler = async (req, res) => {
  await cancelPracticeAppointment(ownUserId(req), id(req), cancelPracticeConsultation.parse(req.body).revision);
  res.sendStatus(204);
};

export const listConsultationInvites: RequestHandler = async (req, res) => {
  res.json({ invitations: await listPatientConsultationInvites(ownUserId(req)) });
};

export const respondConsultationInvite: RequestHandler = async (req, res) => {
  const patient = getAuthUser(req);
  const { decision } = practiceInvitationResponse.parse(req.body);
  if (decision === 'ACCEPT' && !coversArea(patient.privacyVersion, 'appointmentSchedule')) {
    throw new AppError(403, 'PRIVACY_CONSENT_REQUIRED', 'Leia o aviso de privacidade da agenda antes de aceitar.');
  }
  await respondToPracticeInvitation(patient.id, id(req), decision);
  res.sendStatus(204);
};
