import { logger } from './logger.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// Apaga do banco o que passou do prazo, ao subir a API e depois uma vez por dia. Como o Railway troca a API a
// cada deploy, a limpeza também roda nessas horas; ela é idempotente, então rodar a mais não faz mal.
export function scheduleDailyCleanup(what: string, prune: () => Promise<number>): () => void {
  const run = () => {
    prune().then(
      (count) => {
        if (count > 0) logger.info({ count }, `${what}: prazo vencido apagado`);
      },
      (err: unknown) => logger.error({ err }, `${what}: falha na limpeza diária`),
    );
  };
  run();
  const timer = setInterval(run, DAY_MS);
  // Não segura a API de pé no encerramento.
  timer.unref();
  return () => clearInterval(timer);
}
