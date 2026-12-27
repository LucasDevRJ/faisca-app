import type { Request, RequestHandler, Response } from 'express';
import { getAuthSession } from '../../middlewares/require-auth.js';
import { getPatientLink } from '../../middlewares/require-patient-access.js';
import { patientParamsSchema } from '../therapist/therapist.schema.js';
import { reportQuerySchema } from './cycle-report.schema.js';
import { generateCycleReport, getCycleReportOptions } from './cycle-report.service.js';

function audience(req: Request, res: Response, professional: boolean) {
  const { userId: actorId, sessionVersion } = getAuthSession(req);
  return professional
    ? { actorId, sessionVersion, patientId: patientParamsSchema.parse(req.params).patientId, linkId: getPatientLink(res).id }
    : { actorId, sessionVersion, patientId: actorId };
}

export function cycleReportController(professional: boolean) {
  const options: RequestHandler = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await getCycleReportOptions(audience(req, res, professional)));
  };
  const download: RequestHandler = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const pdf = await generateCycleReport(audience(req, res, professional), reportQuerySchema.parse(req.query));
    res.attachment('faisca-registros-ciclo.pdf').type('application/pdf').send(pdf);
  };
  return { options, download };
}
