import { Router } from 'express';
import { AppError } from '../../errors/app-error.js';
import { createRateLimit } from '../../middlewares/rate-limit.js';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { createAiTextReviewController } from './ai-text-review.controller.js';
import { requireTextReviewCsrf, textReviewCsrfToken } from './ai-text-review.csrf.js';
import type { TextReviewProvider } from './ai-text-review.provider.js';
import { createAiTextReviewService, type TextReviewLimits } from './ai-text-review.service.js';

// Revisão leve opcional do próprio texto em edição pelo paciente (DEC-160).
// Contexto A (paciente): nunca lê nem altera registros no banco; conta só de terapeuta recebe 403.
export function createAiTextReviewRoutes(provider?: TextReviewProvider, limits?: TextReviewLimits) {
  const router = Router();

  router.get('/ai-text-review/csrf', requireAuth, requirePatient, textReviewCsrfToken);

  router.post(
    '/ai-text-review/review',
    requireAuth,
    requirePatient,
    requireTextReviewCsrf,
    createRateLimit({ windowMinutes: 1, limit: 5, key: 'user' }),
    async (req, res, next) => {
      if (!provider) {
        throw new AppError(
          503,
          'AI_TEXT_REVIEW_DISABLED',
          'A revisão leve com IA não está disponível agora. Você pode continuar escrevendo e salvando normalmente.',
        );
      }
      return createAiTextReviewController(createAiTextReviewService(provider, limits)).review(req, res, next);
    },
  );

  return router;
}
