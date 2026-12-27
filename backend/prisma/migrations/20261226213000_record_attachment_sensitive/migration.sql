-- AlterTable
ALTER TABLE "RecordAttachment" ADD COLUMN     "sensitive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sensitiveReason" VARCHAR(100);

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do Zod e do service
-- (DEC-197, mesmo desenho da DEC-181). O motivo só existe com o aviso e com 1 a 100 caracteres.
ALTER TABLE "RecordAttachment" ADD CONSTRAINT "RecordAttachment_sensitiveReason_check" CHECK (
  "sensitiveReason" IS NULL
  OR ("sensitive" AND char_length("sensitiveReason") BETWEEN 1 AND 100)
);
