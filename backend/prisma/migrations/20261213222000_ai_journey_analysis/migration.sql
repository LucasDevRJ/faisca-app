-- Minha jornada com IA para o próprio paciente (DEC-173). Aditiva: coluna opcional no usuário e
-- duas tabelas novas; pode subir antes das telas.

-- CreateEnum
CREATE TYPE "AiJourneyStatus" AS ENUM ('GERANDO', 'PRONTA', 'BASE_INSUFICIENTE', 'FALHOU');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "aiJourneyConsentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PatientJourneyAnalysis" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "periodFrom" DATE NOT NULL,
    "periodTo" DATE NOT NULL,
    "status" "AiJourneyStatus" NOT NULL DEFAULT 'GERANDO',
    "base" JSONB,
    "monthlyMetrics" JSONB,
    "content" JSONB,
    "model" TEXT,
    "promptVersion" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "generatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientJourneyAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiJourneyUsage" (
    "month" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiJourneyUsage_pkey" PRIMARY KEY ("month")
);

-- CreateIndex
CREATE INDEX "PatientJourneyAnalysis_userId_createdAt_idx" ON "PatientJourneyAnalysis"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "PatientJourneyAnalysis" ADD CONSTRAINT "PatientJourneyAnalysis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do código (DEC-173).
ALTER TABLE "PatientJourneyAnalysis" ADD CONSTRAINT "PatientJourneyAnalysis_period_check" CHECK ("periodFrom" <= "periodTo");
-- Só a leitura pronta tem conteúdo; as outras nunca guardam texto da IA.
ALTER TABLE "PatientJourneyAnalysis" ADD CONSTRAINT "PatientJourneyAnalysis_content_check" CHECK (("status" = 'PRONTA') = ("content" IS NOT NULL));
ALTER TABLE "PatientJourneyAnalysis" ADD CONSTRAINT "PatientJourneyAnalysis_tokens_check" CHECK (
  ("inputTokens" IS NULL OR "inputTokens" >= 0) AND ("outputTokens" IS NULL OR "outputTokens" >= 0)
);
ALTER TABLE "AiJourneyUsage" ADD CONSTRAINT "AiJourneyUsage_month_check" CHECK ("month" ~ '^[0-9]{4}-[0-9]{2}$');
ALTER TABLE "AiJourneyUsage" ADD CONSTRAINT "AiJourneyUsage_calls_check" CHECK ("calls" >= 0);
