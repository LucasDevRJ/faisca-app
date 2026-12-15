-- AlterTable
ALTER TABLE "ThoughtRecord" ADD COLUMN "externalVideoUrl" TEXT;

-- AlterTable
ALTER TABLE "TensionEpisode" ADD COLUMN "externalVideoUrl" TEXT;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do Zod (DEC-175).
ALTER TABLE "ThoughtRecord" ADD CONSTRAINT "ThoughtRecord_externalVideoUrl_check" CHECK (
  "externalVideoUrl" IS NULL OR (char_length("externalVideoUrl") BETWEEN 1 AND 500 AND "externalVideoUrl" LIKE 'https://%')
);

ALTER TABLE "TensionEpisode" ADD CONSTRAINT "TensionEpisode_externalVideoUrl_check" CHECK (
  "externalVideoUrl" IS NULL OR (char_length("externalVideoUrl") BETWEEN 1 AND 500 AND "externalVideoUrl" LIKE 'https://%')
);
