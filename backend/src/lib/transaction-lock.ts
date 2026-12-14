import type { Prisma } from '../generated/prisma/client.js';

// Mantém leitura e gravação do mesmo calendário juntas, inclusive entre instâncias da API.
export async function lockTransaction(tx: Prisma.TransactionClient, scope: string): Promise<void> {
  await tx.$queryRaw`SELECT 1::int FROM pg_advisory_xact_lock(hashtextextended(${scope}, 0))`;
}
