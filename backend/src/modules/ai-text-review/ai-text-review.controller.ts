import type { RequestHandler } from 'express';
import { getAuthUser } from '../../middlewares/require-auth.js';
import { textReviewRequestSchema } from './ai-text-review.schema.js';
import type { createAiTextReviewService } from './ai-text-review.service.js';

export function createAiTextReviewController(service: ReturnType<typeof createAiTextReviewService>) {
  const review: RequestHandler = async (req, res) => {
    const input = textReviewRequestSchema.parse(req.body);
    res.json(await service.review(getAuthUser(req).id, input));
  };
  return { review };
}
