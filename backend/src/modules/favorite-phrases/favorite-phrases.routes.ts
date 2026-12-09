import { Router } from 'express';
import { requireAuth } from '../../middlewares/require-auth.js';
import { createFavoritePhrasesController } from './favorite-phrases.controller.js';
import { createFavoritePhrasesService } from './favorite-phrases.service.js';

// Gaveta de frases (DEC-168). Desde a DEC-171, para qualquer perfil (paciente e profissional), sempre
// só a gaveta da própria conta: o id sai da sessão, e não há rota para ler a gaveta de outra pessoa.
// Não é dado de saúde nem de paciente: só o código da frase guardada.
export function createFavoritePhrasesRoutes() {
  const controller = createFavoritePhrasesController(createFavoritePhrasesService());
  const router = Router();

  router.get('/phrases/favorites', requireAuth, controller.list);
  router.put('/phrases/favorites/:phraseId', requireAuth, controller.add);
  router.delete('/phrases/favorites/:phraseId', requireAuth, controller.remove);

  return router;
}
