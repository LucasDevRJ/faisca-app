import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { practicePrivacyNotice } from './practice-privacy.js';
import { practicePrivacyAcceptanceSchema } from './practice.schema.js';
import { acceptPracticePrivacy, hasPracticePrivacyAcceptance } from './practice.service.js';

export const showPracticePrivacy: RequestHandler = async (req, res) => {
  const accepted = await hasPracticePrivacyAcceptance(getAuthUser(req).id);
  res.json({ ...practicePrivacyNotice, accepted });
};

export const recordPracticePrivacyAcceptance: RequestHandler = async (req, res) => {
  const { version } = practicePrivacyAcceptanceSchema.parse(req.body);
  await acceptPracticePrivacy(getAuthUser(req).id, version);
  res.sendStatus(204);
};
