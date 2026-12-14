-- Compartilhamento opcional de "Minha jornada com IA" com a psicóloga vinculada (DEC-174).
-- Aditiva: coluna opcional no vínculo; pode subir antes das telas.

-- AlterTable
ALTER TABLE "TherapistLink" ADD COLUMN "aiJourneySharedAt" TIMESTAMP(3);
