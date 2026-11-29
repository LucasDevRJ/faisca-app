-- AlterTable
ALTER TABLE "User" ADD COLUMN     "livelyMotion" BOOLEAN NOT NULL DEFAULT false;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do serviço de perfil (DEC-146).
-- "Animações vivas" e "Menos movimento" nunca ficam ligadas juntas.
ALTER TABLE "User" ADD CONSTRAINT "User_motion_exclusive_check" CHECK (NOT ("reducedMotion" AND "livelyMotion"));
