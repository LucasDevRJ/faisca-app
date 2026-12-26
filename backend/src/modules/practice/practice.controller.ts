import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { practiceNoticeFor } from './practice-privacy.js';
import { practicePrivacyAcceptanceSchema } from './practice.schema.js';
import { acceptPracticePrivacy, hasPracticePrivacyAcceptance } from './practice.service.js';

export const showPracticePrivacy: RequestHandler = async (req, res) => {
  const account = getAuthUser(req);
  res.json({ ...practiceNoticeFor(account), accepted: await hasPracticePrivacyAcceptance(account) });
};

export const recordPracticePrivacyAcceptance: RequestHandler = async (req, res) => {
  const { version } = practicePrivacyAcceptanceSchema.parse(req.body);
  await acceptPracticePrivacy(getAuthUser(req), version);
  res.sendStatus(204);
};
