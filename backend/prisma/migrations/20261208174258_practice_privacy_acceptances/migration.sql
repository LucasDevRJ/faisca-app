-- CreateTable
CREATE TABLE "PracticePrivacyAcceptance" (
    "professionalId" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PracticePrivacyAcceptance_pkey" PRIMARY KEY ("professionalId","version")
);

-- AddForeignKey
ALTER TABLE "PracticePrivacyAcceptance" ADD CONSTRAINT "PracticePrivacyAcceptance_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Mesmo limite da validação de aceite na API (DEC-168).
ALTER TABLE "PracticePrivacyAcceptance" ADD CONSTRAINT "PracticePrivacyAcceptance_version_check"
  CHECK (char_length("version") BETWEEN 1 AND 32);
