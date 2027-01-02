-- Erros de senha seguidos com a conta aberta, por aparelho (DEC-209, #555). Aditiva: só uma tabela nova.

-- CreateTable
CREATE TABLE "PasswordFailure" (
    "userId" UUID NOT NULL,
    "sessionId" TEXT NOT NULL,
    "failures" INTEGER NOT NULL,
    "lastFailedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordFailure_pkey" PRIMARY KEY ("userId","sessionId")
);

-- AddForeignKey
ALTER TABLE "PasswordFailure" ADD CONSTRAINT "PasswordFailure_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa (DEC-209). Depois do 20º erro, o aparelho não
-- tem mais tentativas.
ALTER TABLE "PasswordFailure" ADD CONSTRAINT "PasswordFailure_failures_check" CHECK ("failures" BETWEEN 1 AND 20);
