-- AlterTable
ALTER TABLE "TensionEpisode" ADD COLUMN     "externalLinkSensitive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "externalLinkSensitiveReason" TEXT;

-- AlterTable
ALTER TABLE "ThoughtRecord" ADD COLUMN     "externalLinkSensitive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "externalLinkSensitiveReason" TEXT;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do Zod e do service
-- (DEC-181). O aviso só existe com link; o motivo, só com o aviso e com 1 a 100 caracteres.
ALTER TABLE "ThoughtRecord" ADD CONSTRAINT "ThoughtRecord_externalLinkSensitive_check" CHECK (
  NOT "externalLinkSensitive" OR "externalVideoUrl" IS NOT NULL
);

ALTER TABLE "ThoughtRecord" ADD CONSTRAINT "ThoughtRecord_externalLinkSensitiveReason_check" CHECK (
  "externalLinkSensitiveReason" IS NULL
  OR ("externalLinkSensitive" AND char_length("externalLinkSensitiveReason") BETWEEN 1 AND 100)
);

ALTER TABLE "TensionEpisode" ADD CONSTRAINT "TensionEpisode_externalLinkSensitive_check" CHECK (
  NOT "externalLinkSensitive" OR "externalVideoUrl" IS NOT NULL
);

ALTER TABLE "TensionEpisode" ADD CONSTRAINT "TensionEpisode_externalLinkSensitiveReason_check" CHECK (
  "externalLinkSensitiveReason" IS NULL
  OR ("externalLinkSensitive" AND char_length("externalLinkSensitiveReason") BETWEEN 1 AND 100)
);
