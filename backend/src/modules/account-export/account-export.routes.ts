import { Router, type ErrorRequestHandler } from 'express';
import { AppError } from '../../errors/app-error.js';
import { requireAuth } from '../../middlewares/require-auth.js';
import { createRateLimit } from '../../middlewares/rate-limit.js';
import type { PasswordCheck } from '../auth/password-check.js';
import type { TwoFactorService } from '../two-factor/two-factor.service.js';
import { createAccountExportController } from './account-export.controller.js';
import { exportCsrfToken, requireExportCsrf } from './account-export.csrf.js';
import type { ExportStores } from './account-export.files.js';
import { renderExportErrorPage } from './account-export.html.js';

// Tanto paciente quanto profissional pedem apenas a cópia da própria conta, sempre pela sessão.
export function createAccountExportRoutes(twoFactor: TwoFactorService, passwordCheck: PasswordCheck, stores: ExportStores) {
  const router = Router();
  const controller = createAccountExportController(twoFactor, passwordCheck, stores);
  router.get('/account/export/csrf', requireAuth, exportCsrfToken);
  router.post('/account/export/authorize', requireAuth, requireExportCsrf, ...passwordCheck.limits,
    createRateLimit({ windowMinutes: 60, limit: 20, key: 'user' }), controller.authorize);
  router.get('/account/export/download', requireAuth,
    createRateLimit({ windowMinutes: 60, limit: 10, key: 'user' }), controller.download);
  // O navegador inicia o download sem acumular o ZIP em um Blob. Se a preparação falhar antes
  // de enviar os cabeçalhos, uma navegação recebe uma página de erro legível; clientes da API
  // continuam recebendo o JSON padrão.
  const downloadError: ErrorRequestHandler = (error, req, res, next) => {
    if (res.headersSent || !(error instanceof AppError) || !req.get('Accept')?.includes('text/html')) { next(error); return; }
    res.status(error.statusCode).set('Cache-Control', 'no-store').type('html').send(renderExportErrorPage(error.message));
  };
  router.use('/account/export/download', downloadError);
  return router;
}
