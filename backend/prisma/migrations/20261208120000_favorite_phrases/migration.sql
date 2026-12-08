-- Gaveta de frases (DEC-168). Aditiva: tabela nova com as frases de acolhimento (DEC-167) que o
-- paciente guardou. Guarda só o código fixo da frase, nunca texto escrito pela pessoa.

-- CreateTable
CREATE TABLE "FavoritePhrase" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "phraseId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FavoritePhrase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FavoritePhrase_userId_createdAt_idx" ON "FavoritePhrase"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FavoritePhrase_userId_phraseId_key" ON "FavoritePhrase"("userId", "phraseId");

-- AddForeignKey
ALTER TABLE "FavoritePhrase" ADD CONSTRAINT "FavoritePhrase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do Zod (DEC-168).
ALTER TABLE "FavoritePhrase" ADD CONSTRAINT "FavoritePhrase_phraseId_check" CHECK ("phraseId" ~ '^f[0-9]{2}$');
