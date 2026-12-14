-- CreateTable
CREATE TABLE "PracticePatient" (
    "id" UUID NOT NULL,
    "professionalId" UUID NOT NULL,
    "linkId" UUID,
    "name" TEXT NOT NULL,
    "contact" TEXT,
    "observation" TEXT,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "PracticePatient_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PracticePatient_professionalId_archivedAt_idx" ON "PracticePatient"("professionalId", "archivedAt");

-- CreateIndex
CREATE INDEX "PracticePatient_linkId_idx" ON "PracticePatient"("linkId");

-- AddForeignKey
ALTER TABLE "PracticePatient" ADD CONSTRAINT "PracticePatient_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticePatient" ADD CONSTRAINT "PracticePatient_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "TherapistLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Mesmos limites validados pela API de fichas (DEC-172).
ALTER TABLE "PracticePatient" ADD CONSTRAINT "PracticePatient_name_check"
    CHECK (char_length("name") BETWEEN 1 AND 120);
ALTER TABLE "PracticePatient" ADD CONSTRAINT "PracticePatient_contact_check"
    CHECK ("contact" IS NULL OR char_length("contact") BETWEEN 1 AND 160);
ALTER TABLE "PracticePatient" ADD CONSTRAINT "PracticePatient_observation_check"
    CHECK ("observation" IS NULL OR char_length("observation") BETWEEN 1 AND 300);
