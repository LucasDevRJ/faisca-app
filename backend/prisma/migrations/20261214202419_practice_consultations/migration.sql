-- CreateEnum
CREATE TYPE "PracticeInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "PracticeConsultation" (
    "id" UUID NOT NULL,
    "practicePatientId" UUID NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "frequency" "AppointmentFrequency",
    "revision" INTEGER NOT NULL DEFAULT 1,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "PracticeConsultation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PracticeConsultationInvite" (
    "id" UUID NOT NULL,
    "consultationId" UUID NOT NULL,
    "linkId" UUID NOT NULL,
    "appointmentId" UUID,
    "revision" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "status" "PracticeInvitationStatus" NOT NULL DEFAULT 'PENDING',
    "withdrawnAt" TIMESTAMP(3),

    CONSTRAINT "PracticeConsultationInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PracticeConsultation_practicePatientId_startsAt_idx" ON "PracticeConsultation"("practicePatientId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "PracticeConsultationInvite_appointmentId_key" ON "PracticeConsultationInvite"("appointmentId");

-- CreateIndex
CREATE INDEX "PracticeConsultationInvite_linkId_status_startsAt_idx" ON "PracticeConsultationInvite"("linkId", "status", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "PracticeConsultationInvite_consultationId_revision_key" ON "PracticeConsultationInvite"("consultationId", "revision");

-- AddForeignKey
ALTER TABLE "PracticeConsultation" ADD CONSTRAINT "PracticeConsultation_practicePatientId_fkey" FOREIGN KEY ("practicePatientId") REFERENCES "PracticePatient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeConsultationInvite" ADD CONSTRAINT "PracticeConsultationInvite_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "PracticeConsultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeConsultationInvite" ADD CONSTRAINT "PracticeConsultationInvite_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "TherapistLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticeConsultationInvite" ADD CONSTRAINT "PracticeConsultationInvite_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Limites da agenda (DEC-175), além das verificações feitas pela API.
ALTER TABLE "PracticeConsultation" ADD CONSTRAINT "PracticeConsultation_valid_slot_check"
CHECK ("revision" > 0 AND "endsAt" - "startsAt" BETWEEN INTERVAL '15 minutes' AND INTERVAL '180 minutes');

ALTER TABLE "PracticeConsultationInvite" ADD CONSTRAINT "PracticeConsultationInvite_valid_state_check"
CHECK (
    "revision" > 0
    AND ("appointmentId" IS NULL OR "status" = 'ACCEPTED')
    AND (("status" = 'WITHDRAWN') = ("withdrawnAt" IS NOT NULL))
);
