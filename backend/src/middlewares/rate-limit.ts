import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { AppError } from '../errors/app-error.js';
import { logger } from '../lib/logger.js';

// Contagem em memória: basta enquanto a API roda em uma instância só no Railway.
// Cada createApp() cria limitadores novos, então os testes não interferem entre si.

type LimitOptions = {
  windowMinutes: number;
  limit: number;
  // 'user' e 'session' só valem depois do requireAuth. 'session' separa os aparelhos da mesma
  // conta, pelo id da sessão no JWT (DEC-085).
  key: 'ip' | 'email' | 'ip+email' | 'user' | 'session';
  // Conta só as tentativas que falharam (usado no login).
  onlyFailures?: boolean;
};

export function tooManyRequests() {
  return new AppError(
    429,
    'TOO_MANY_REQUESTS',
    'Muitas tentativas seguidas. Respire um pouco e tente de novo daqui a alguns minutos.',
  );
}

function clientIp(req: Request): string {
  // ipKeyGenerator agrupa IPv6 por sub-rede, para não burlar o limite trocando de endereço.
  return ipKeyGenerator(req.ip ?? 'unknown');
}

function bodyEmail(req: Request): string {
  const email: unknown = req.body?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function createRateLimit({ windowMinutes, limit, key, onlyFailures = false }: LimitOptions) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: onlyFailures,
    // Nas rotas que conferem a senha, um pedido recusado por outro motivo depois da senha certa não é uma tentativa
    // errada. Quem marca é a rota: sem a marca, qualquer recusa conta.
    requestWasSuccessful: (_req, res) => res.statusCode < 400 || res.locals.passwordConfirmed === true,
    // O e-mail entra na chave, mas a chave nunca é logada.
    keyGenerator: (req) => {
      if (key === 'ip') return clientIp(req);
      if (key === 'email') return `email:${bodyEmail(req)}`;
      if (key === 'user') return `user:${req.user?.id ?? clientIp(req)}`;
      if (key === 'session') return `session:${req.user?.id ?? clientIp(req)}|${req.sessionId ?? ''}`;
      return `${clientIp(req)}|${bodyEmail(req)}`;
    },
    handler: (_req, res) => {
      const { statusCode, code, message } = tooManyRequests();
      res.status(statusCode).json({ error: { code, message } });
    },
    // Avisos de configuração (ex.: trust proxy errado) vão para o pino, não para o console.
    logger: {
      error: (err, message) => logger.error({ err }, message ?? 'Erro no rate limit'),
      warn: (err, message) => logger.warn({ err }, message ?? 'Aviso do rate limit'),
    },
  });
}

// Rotas que conferem a senha com a sessão aberta (DEC-085), sempre junto da conta de erros seguidos que fica no
// banco (modules/auth/password-check.ts, DEC-209). Os contadores valem para todas juntas: trocar de rota não dá
// tentativas novas. Por sessão, o mesmo limite do login; por conta, um teto mais folgado, para quem roubou uma
// sessão não travar o "Sair de todos" da dona da conta.
export function createPasswordCheckLimits() {
  return [
    createRateLimit({ windowMinutes: 15, limit: 10, key: 'session', onlyFailures: true }),
    createRateLimit({ windowMinutes: 15, limit: 30, key: 'user', onlyFailures: true }),
  ];
}

// Limite por conta para as rotas que gravam registros de uma área (DEC-123): barra scripts sem
// atrapalhar o uso real. Cada área cria o próprio contador junto com as rotas.
export const RECORD_WRITE_LIMIT_PER_MINUTE = 30;

export function createRecordWriteLimit() {
  return createRateLimit({ windowMinutes: 1, limit: RECORD_WRITE_LIMIT_PER_MINUTE, key: 'user' });
}
