-- Dicas discretas de recursos do app (DEC-163, issue #153). Aditiva: preferência na conta e
-- tabela de dicas já vistas, para valer em todos os aparelhos e respeitar no máximo uma por dia.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "tipsDisabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "SeenTip" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tipId" TEXT NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeenTip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeenTip_userId_seenAt_idx" ON "SeenTip"("userId", "seenAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeenTip_userId_tipId_key" ON "SeenTip"("userId", "tipId");

-- AddForeignKey
ALTER TABLE "SeenTip" ADD CONSTRAINT "SeenTip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do Zod (DEC-163).
ALTER TABLE "SeenTip" ADD CONSTRAINT "SeenTip_tipId_check" CHECK (char_length("tipId") BETWEEN 1 AND 64);
