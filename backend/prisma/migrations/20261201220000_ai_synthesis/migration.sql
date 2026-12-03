-- Síntese do período com IA para a psicóloga (DEC-152). Aditiva: coluna opcional no vínculo e
-- duas tabelas novas; pode subir antes das telas.

-- CreateEnum
CREATE TYPE "AiSynthesisStatus" AS ENUM ('GERANDO', 'PRONTA', 'BASE_INSUFICIENTE', 'FALHOU');

-- AlterTable
ALTER TABLE "TherapistLink" ADD COLUMN "aiSynthesisConsentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AiSynthesis" (
    "id" UUID NOT NULL,
    "linkId" UUID NOT NULL,
    "periodFrom" DATE NOT NULL,
    "periodTo" DATE NOT NULL,
    "status" "AiSynthesisStatus" NOT NULL DEFAULT 'GERANDO',
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "base" JSONB,
    "metrics" JSONB,
    "content" JSONB,
    "model" TEXT,
    "promptVersion" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "generatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiSynthesis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiSynthesisUsage" (
    "month" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiSynthesisUsage_pkey" PRIMARY KEY ("month")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiSynthesis_linkId_periodTo_key" ON "AiSynthesis"("linkId", "periodTo");

-- AddForeignKey
ALTER TABLE "AiSynthesis" ADD CONSTRAINT "AiSynthesis_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "TherapistLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do código (DEC-152).
ALTER TABLE "AiSynthesis" ADD CONSTRAINT "AiSynthesis_period_check" CHECK ("periodFrom" <= "periodTo");
ALTER TABLE "AiSynthesis" ADD CONSTRAINT "AiSynthesis_attempts_check" CHECK ("attempts" BETWEEN 1 AND 2);
-- Só a síntese pronta tem conteúdo; as outras nunca guardam texto da IA.
ALTER TABLE "AiSynthesis" ADD CONSTRAINT "AiSynthesis_content_check" CHECK (("status" = 'PRONTA') = ("content" IS NOT NULL));
ALTER TABLE "AiSynthesis" ADD CONSTRAINT "AiSynthesis_tokens_check" CHECK (
  ("inputTokens" IS NULL OR "inputTokens" >= 0) AND ("outputTokens" IS NULL OR "outputTokens" >= 0)
);
ALTER TABLE "AiSynthesisUsage" ADD CONSTRAINT "AiSynthesisUsage_month_check" CHECK ("month" ~ '^[0-9]{4}-[0-9]{2}$');
ALTER TABLE "AiSynthesisUsage" ADD CONSTRAINT "AiSynthesisUsage_calls_check" CHECK ("calls" >= 0);
