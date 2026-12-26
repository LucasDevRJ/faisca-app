import { prisma } from '../../lib/prisma.js';

// Contas excluídas, só pelo id (DEC-077): a lista serve para apagar de novo essas contas depois de
// restaurar uma cópia de segurança (DEC-075, docs/DEPLOY.md). Fica o mesmo tempo que as cópias.
export const DELETED_ACCOUNT_RETENTION_DAYS = 35;

const DAY_MS = 24 * 60 * 60 * 1000;

// Apaga da lista o que passou do prazo. Devolve quantos saíram.
export async function pruneDeletedAccounts(now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - DELETED_ACCOUNT_RETENTION_DAYS * DAY_MS);
  const { count } = await prisma.deletedAccount.deleteMany({ where: { deletedAt: { lt: before } } });
  return count;
}
