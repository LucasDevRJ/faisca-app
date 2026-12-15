-- Financeiro do Consultório (DEC-176, #436). Aditiva: coluna opcional e tabela nova.

-- AlterTable
ALTER TABLE "PracticePatient" ADD COLUMN     "sessionFeeCents" INTEGER;

-- CreateEnum
CREATE TYPE "PracticeChargeStatus" AS ENUM ('PENDING', 'PAID', 'WAIVED');

-- CreateEnum
CREATE TYPE "PracticePaymentMethod" AS ENUM ('PIX', 'DINHEIRO', 'CARTAO', 'TRANSFERENCIA');

-- CreateTable
CREATE TABLE "PracticeCharge" (
    "id" UUID NOT NULL,
    "consultationId" UUID NOT NULL,
    "status" "PracticeChargeStatus" NOT NULL,
    "amountCents" INTEGER,
    "paidOn" DATE,
    "method" "PracticePaymentMethod",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PracticeCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PracticeCharge_consultationId_key" ON "PracticeCharge"("consultationId");

-- AddForeignKey
ALTER TABLE "PracticeCharge" ADD CONSTRAINT "PracticeCharge_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "PracticeConsultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do Zod (DEC-176).
-- Valores em centavos, de R$ 0,01 a R$ 10.000,00.
ALTER TABLE "PracticePatient" ADD CONSTRAINT "PracticePatient_sessionFeeCents_check"
    CHECK ("sessionFeeCents" IS NULL OR "sessionFeeCents" BETWEEN 1 AND 1000000);
ALTER TABLE "PracticeCharge" ADD CONSTRAINT "PracticeCharge_amountCents_check"
    CHECK ("amountCents" IS NULL OR "amountCents" BETWEEN 1 AND 1000000);
-- Pago tem valor, data e forma; a receber e sem cobrança não têm data nem forma.
ALTER TABLE "PracticeCharge" ADD CONSTRAINT "PracticeCharge_valid_state_check"
CHECK (
    ("status" = 'PAID' AND "amountCents" IS NOT NULL AND "paidOn" IS NOT NULL AND "method" IS NOT NULL)
    OR ("status" <> 'PAID' AND "paidOn" IS NULL AND "method" IS NULL)
);
