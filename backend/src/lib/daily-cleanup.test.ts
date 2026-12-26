import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { scheduleDailyCleanup } from './daily-cleanup.js';
import { logger } from './logger.js';

const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('limpa ao subir e uma vez por dia; uma falha vai para o log e não impede a próxima', async () => {
  const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
  const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  const prune = vi.fn<() => Promise<number>>()
    .mockResolvedValueOnce(2).mockRejectedValueOnce(new Error('banco fora')).mockResolvedValue(0);

  const stop = scheduleDailyCleanup('Lista fictícia', prune);
  await vi.advanceTimersByTimeAsync(0);
  expect(prune).toHaveBeenCalledTimes(1);
  expect(info.mock.calls).toEqual([[{ count: 2 }, 'Lista fictícia: prazo vencido apagado']]);

  await vi.advanceTimersByTimeAsync(DAY_MS);
  expect(prune).toHaveBeenCalledTimes(2);
  expect(error).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(DAY_MS);
  expect(prune).toHaveBeenCalledTimes(3);
  // Sem nada vencido, não escreve no log.
  expect(info).toHaveBeenCalledTimes(1);

  stop();
  await vi.advanceTimersByTimeAsync(DAY_MS);
  expect(prune).toHaveBeenCalledTimes(3);
});
