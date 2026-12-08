import { Router } from 'express';
import { requireAuth } from '../../middlewares/require-auth.js';
import { requirePatient } from '../../middlewares/require-patient.js';
import { createFavoritePhrasesController } from './favorite-phrases.controller.js';
import { createFavoritePhrasesService } from './favorite-phrases.service.js';

// Gaveta de frases (DEC-168). Contexto A: só o paciente, só a própria gaveta. A profissional
// não tem rota para ler a gaveta de ninguém. Não é dado de saúde: só o código da frase guardada.
export function createFavoritePhrasesRoutes() {
  const controller = createFavoritePhrasesController(createFavoritePhrasesService());
  const router = Router();
  const patient = [requireAuth, requirePatient];

  router.get('/phrases/favorites', ...patient, controller.list);
  router.put('/phrases/favorites/:phraseId', ...patient, controller.add);
  router.delete('/phrases/favorites/:phraseId', ...patient, controller.remove);

  return router;
}
