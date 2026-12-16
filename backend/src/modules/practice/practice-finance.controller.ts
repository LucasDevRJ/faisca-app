import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import {
  practiceChargeInput, practiceChargeParams, practiceFinanceQuery, practiceFinanceYearQuery,
} from './practice-finance.schema.js';
import { getPracticeFinance, getPracticeFinanceYear, savePracticeCharge } from './practice-finance.service.js';

export const showFinance: RequestHandler = async (req, res) => {
  res.json(await getPracticeFinance(getAuthUser(req).id, practiceFinanceQuery.parse(req.query)));
};

export const showFinanceYear: RequestHandler = async (req, res) => {
  res.json(await getPracticeFinanceYear(getAuthUser(req).id, practiceFinanceYearQuery.parse(req.query)));
};

export const saveCharge: RequestHandler = async (req, res) => {
  const { id } = practiceChargeParams.parse(req.params);
  await savePracticeCharge(getAuthUser(req).id, id, practiceChargeInput.parse(req.body));
  res.sendStatus(204);
};
