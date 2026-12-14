import type { Request, Response } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { getPatientLink } from '../../middlewares/require-patient-access.js';
import { setJourneyConsentSchema, setJourneyShareSchema } from './ai-journey.schema.js';
import type { createAiJourneyService } from './ai-journey.service.js';

type AiJourneyService = ReturnType<typeof createAiJourneyService>;

export function createAiJourneyController(service: AiJourneyService) {
  return {
    async getState(req: Request, res: Response) {
      const result = await service.getState(req.user!.id, req.user!.privacyVersion);
      res.json(result);
    },

    async setConsent(req: Request, res: Response) {
      const { consent } = setJourneyConsentSchema.parse(req.body);
      const result = await service.setConsent(req.user!.id, req.user!.privacyVersion, consent);
      res.json(result);
    },

    async setShare(req: Request, res: Response) {
      const { linkId, shared } = setJourneyShareSchema.parse(req.body);
      const result = await service.setShare(req.user!.id, req.user!.privacyVersion, linkId, shared);
      res.json(result);
    },

    async generate(req: Request, res: Response) {
      const result = await service.generate(req.user!.id, req.user!.privacyVersion);
      res.status(201).json(result);
    },

    async listForTherapist(req: Request, res: Response) {
      const result = await service.listForTherapist(
        String(req.params.patientId),
        getPatientLink(res),
        getAuthUser(req).privacyVersion,
      );
      res.json(result);
    },
  };
}
