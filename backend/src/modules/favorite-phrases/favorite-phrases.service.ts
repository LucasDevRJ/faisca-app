import { prisma } from '../../lib/prisma.js';

// Gaveta de frases (DEC-168). Qualquer perfil (DEC-171): só a própria lista, pelo id da sessão.
// Devolve só os códigos, do mais recente ao mais antigo, sem userId nem data.
export function createFavoritePhrasesService() {
  async function list(userId: string) {
    const rows = await prisma.favoritePhrase.findMany({
      where: { userId },
      select: { phraseId: true },
      orderBy: [{ createdAt: 'desc' }, { phraseId: 'asc' }],
    });
    return { phraseIds: rows.map((row) => row.phraseId) };
  }

  return {
    list,
    // Idempotente: guardar de novo a mesma frase não duplica nem muda a ordem.
    async add(userId: string, phraseId: string) {
      await prisma.favoritePhrase.upsert({
        where: { userId_phraseId: { userId, phraseId } },
        create: { userId, phraseId },
        update: {},
      });
      return list(userId);
    },
    // Tirar uma frase que não está na gaveta não é erro.
    async remove(userId: string, phraseId: string) {
      await prisma.favoritePhrase.deleteMany({ where: { userId, phraseId } });
      return list(userId);
    },
  };
}

export type FavoritePhrasesService = ReturnType<typeof createFavoritePhrasesService>;
