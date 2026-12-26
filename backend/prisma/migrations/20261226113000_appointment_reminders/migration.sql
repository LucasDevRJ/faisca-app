-- Lembrete neutro de consulta para o paciente (DEC-193, issue #503).

-- AlterEnum
ALTER TYPE "ReminderType" ADD VALUE 'CONSULTA_VESPERA';
ALTER TYPE "ReminderType" ADD VALUE 'CONSULTA_2H';

-- CreateEnum
CREATE TYPE "AppointmentReminderTiming" AS ENUM ('VESPERA', 'DUAS_HORAS', 'AMBOS');

-- AlterTable
ALTER TABLE "ReminderSettings"
  ADD COLUMN "appointmentEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "appointmentTiming" "AppointmentReminderTiming" NOT NULL DEFAULT 'VESPERA';
