import type { Request, RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import {
  newPracticeNote, practiceNoteCorrection, practiceNoteDeletion, practiceNoteDraft, practiceNoteParams, practiceNotesQuery,
  practiceNoteVoid,
} from './practice-notes.schema.js';
import {
  correctPracticeNote, createPracticeNote, deletePracticeNoteDraft, getPracticeNote, listPracticeNotes,
  savePracticeNoteDraft, voidPracticeNote,
} from './practice-notes.service.js';
import { practicePatientIdSchema } from './practice-patients.schema.js';

const owner = (req: Request) => getAuthUser(req).id;
const patientId = (req: Request) => practicePatientIdSchema.parse(req.params.id);
const noteId = (req: Request) => practiceNoteParams.parse(req.params).noteId;

export const listNotes: RequestHandler = async (req, res) => {
  const { before } = practiceNotesQuery.parse(req.query);
  res.json(await listPracticeNotes(owner(req), patientId(req), before));
};

export const createNote: RequestHandler = async (req, res) => {
  res.status(201).json(await createPracticeNote(owner(req), patientId(req), newPracticeNote.parse(req.body)));
};

export const getNote: RequestHandler = async (req, res) => {
  res.json(await getPracticeNote(owner(req), noteId(req)));
};

export const saveNoteDraft: RequestHandler = async (req, res) => {
  res.json(await savePracticeNoteDraft(owner(req), noteId(req), practiceNoteDraft.parse(req.body)));
};

export const deleteNoteDraft: RequestHandler = async (req, res) => {
  await deletePracticeNoteDraft(owner(req), noteId(req), practiceNoteDeletion.parse(req.query).revision);
  res.sendStatus(204);
};

export const correctNote: RequestHandler = async (req, res) => {
  res.status(201).json(await correctPracticeNote(owner(req), noteId(req), practiceNoteCorrection.parse(req.body)));
};

export const voidNote: RequestHandler = async (req, res) => {
  await voidPracticeNote(owner(req), noteId(req), practiceNoteVoid.parse(req.body).version);
  res.sendStatus(204);
};
