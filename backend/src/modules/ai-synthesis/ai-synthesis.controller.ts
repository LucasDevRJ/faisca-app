import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { getPatientLink } from '../../middlewares/require-patient-access.js';
import { linkIdSchema } from '../links/links.schema.js';
import { consentBodySchema } from './ai-synthesis.schema.js';
import type { AiSynthesisService } from './ai-synthesis.service.js';

// Paciente: o id sai sempre da sessão. Profissional: o vínculo vem do requireActiveLink, que já
// conferiu a sessão, o perfil e o patientId da URL.
export function createAiSynthesisController(service: AiSynthesisService) {
  const setConsent: RequestHandler = async (req, res) => {
    const user = getAuthUser(req);
    const { linkId } = linkIdSchema.parse(req.params);
    const { consent, patientVisible } = consentBodySchema.parse(req.body);
    res.status(200).json(await service.setConsent(user.id, user.privacyVersion, linkId, consent, patientVisible));
  };

  const listForPatient: RequestHandler = async (req, res) => {
    const user = getAuthUser(req);
    res.status(200).json(await service.listForPatient(user.id, user.privacyVersion));
  };

  const listForTherapist: RequestHandler = async (req, res) => {
    res.status(200).json(await service.listForTherapist(getPatientLink(res), getAuthUser(req).privacyVersion));
  };

  return { setConsent, listForPatient, listForTherapist };
}
