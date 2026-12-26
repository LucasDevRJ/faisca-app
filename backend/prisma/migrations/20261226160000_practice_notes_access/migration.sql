-- Senha de novo para abrir os registros de sessão (DEC-196, #435). Aditiva: só uma tabela nova.

-- CreateTable
CREATE TABLE "PracticeNotesAccess" (
    "userId" UUID NOT NULL,
    "sessionId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "sessionVersion" INTEGER NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL,
    "lastUsedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PracticeNotesAccess_pkey" PRIMARY KEY ("userId","sessionId")
);

-- AddForeignKey
ALTER TABLE "PracticeNotesAccess" ADD CONSTRAINT "PracticeNotesAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa (DEC-196).
-- O token do cookie nunca chega ao banco, só o SHA-256 dele.
ALTER TABLE "PracticeNotesAccess" ADD CONSTRAINT "PracticeNotesAccess_tokenHash_check" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$');
