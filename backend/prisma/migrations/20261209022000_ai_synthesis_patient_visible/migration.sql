-- Fase 2 da #108 (DEC-169): opção do paciente para ver a versão curta da própria síntese.
ALTER TABLE "TherapistLink"
ADD COLUMN "aiSynthesisPatientVisible" BOOLEAN NOT NULL DEFAULT false;
