import type { Request, Response } from 'express';
import { setJourneyConsentSchema } from './ai-journey.schema.js';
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

    async generate(req: Request, res: Response) {
      const result = await service.generate(req.user!.id, req.user!.privacyVersion);
      res.status(201).json(result);
    },
  };
}
