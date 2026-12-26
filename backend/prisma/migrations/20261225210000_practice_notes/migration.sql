-- Registros de sessão do Consultório (DEC-193, #435). Aditiva: tipo e tabela novos.

-- CreateEnum
CREATE TYPE "PracticeNoteKind" AS ENUM ('DEMANDA', 'EVOLUCAO', 'ENCERRAMENTO', 'RESERVADO');

-- CreateTable
CREATE TABLE "PracticeNote" (
    "noteId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "practicePatientId" UUID NOT NULL,
    "consultationId" UUID,
    "kind" "PracticeNoteKind" NOT NULL,
    "occurredOn" DATE NOT NULL,
    "content" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finalizedAt" TIMESTAMP(3),
    "supersededAt" TIMESTAMP(3),
    "voidedAt" TIMESTAMP(3),

    CONSTRAINT "PracticeNote_pkey" PRIMARY KEY ("noteId","version")
);

-- CreateIndex
CREATE INDEX "PracticeNote_practicePatientId_occurredOn_idx" ON "PracticeNote"("practicePatientId", "occurredOn");

-- CreateIndex
CREATE INDEX "PracticeNote_consultationId_idx" ON "PracticeNote"("consultationId");

-- AddForeignKey
ALTER TABLE "PracticeNote" ADD CONSTRAINT "PracticeNote_practicePatientId_fkey" FOREIGN KEY ("practicePatientId") REFERENCES "PracticePatient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeNote" ADD CONSTRAINT "PracticeNote_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "PracticeConsultation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK nem índice parcial): segunda linha de defesa (DEC-193).
-- Cada registro tem uma versão atual só, mesmo com duas correções ao mesmo tempo.
CREATE UNIQUE INDEX "PracticeNote_current_version_key" ON "PracticeNote"("noteId") WHERE "supersededAt" IS NULL;

-- O banco só aceita texto cifrado: v1.<id da chave>.<iv>.<tag>.<texto>. O limite cobre 20.000
-- caracteres de até 3 bytes cada, em base64url, mais o cabeçalho.
ALTER TABLE "PracticeNote" ADD CONSTRAINT "PracticeNote_content_check" CHECK (
    char_length("content") <= 80052
    AND "content" ~ '^v1\.[0-9a-f]{8}\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$'
);

-- Rascunho é sempre a versão 1. Só um registro finalizado pode ser corrigido ou anulado, e só a
-- versão atual pode ser a anulada.
ALTER TABLE "PracticeNote" ADD CONSTRAINT "PracticeNote_valid_state_check" CHECK (
    "version" >= 1
    AND "revision" >= 1
    AND ("finalizedAt" IS NOT NULL OR ("version" = 1 AND "supersededAt" IS NULL AND "voidedAt" IS NULL))
    AND ("supersededAt" IS NULL OR "voidedAt" IS NULL)
);

-- Barra o ano digitado pela metade (ex.: 0026).
ALTER TABLE "PracticeNote" ADD CONSTRAINT "PracticeNote_occurredOn_check" CHECK ("occurredOn" >= DATE '1950-01-01');
