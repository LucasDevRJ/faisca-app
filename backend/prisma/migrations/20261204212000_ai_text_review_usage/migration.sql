-- Revisão leve opcional com IA nos textos do paciente (DEC-160). Aditiva: duas tabelas novas
-- de cota e comprovante do aceite, sem armazenar o texto original nem a sugestão.

-- CreateTable
CREATE TABLE "AiTextReviewUsage" (
    "userId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "consentVersion" TEXT NOT NULL,
    "consentedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiTextReviewUsage_pkey" PRIMARY KEY ("userId","day")
);

-- CreateTable
CREATE TABLE "AiTextReviewMonthlyUsage" (
    "month" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiTextReviewMonthlyUsage_pkey" PRIMARY KEY ("month")
);

-- AddForeignKey
ALTER TABLE "AiTextReviewUsage" ADD CONSTRAINT "AiTextReviewUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do código (DEC-160).
ALTER TABLE "AiTextReviewUsage" ADD CONSTRAINT "AiTextReviewUsage_count_check" CHECK ("count" >= 0);
ALTER TABLE "AiTextReviewUsage" ADD CONSTRAINT "AiTextReviewUsage_consent_check" CHECK (char_length("consentVersion") BETWEEN 1 AND 100);
ALTER TABLE "AiTextReviewMonthlyUsage" ADD CONSTRAINT "AiTextReviewMonthlyUsage_month_check" CHECK ("month" ~ '^[0-9]{4}-[0-9]{2}$');
ALTER TABLE "AiTextReviewMonthlyUsage" ADD CONSTRAINT "AiTextReviewMonthlyUsage_calls_check" CHECK ("calls" >= 0);
