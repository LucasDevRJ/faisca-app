-- CreateEnum
CREATE TYPE "ExternalLinkKind" AS ENUM ('VIDEO', 'NOTICIA', 'POST', 'MUSICA', 'PODCAST', 'OUTRO');

-- AlterTable
ALTER TABLE "TensionEpisode" ADD COLUMN "externalLinkKind" "ExternalLinkKind";

-- AlterTable
ALTER TABLE "ThoughtRecord" ADD COLUMN "externalLinkKind" "ExternalLinkKind";

-- Escrito à mão (o Prisma não gera CHECK): o tipo do link só existe junto com o link (DEC-180),
-- segunda linha de defesa além do Zod e do service.
ALTER TABLE "ThoughtRecord" ADD CONSTRAINT "ThoughtRecord_externalLinkKind_check" CHECK (
  "externalLinkKind" IS NULL OR "externalVideoUrl" IS NOT NULL
);

ALTER TABLE "TensionEpisode" ADD CONSTRAINT "TensionEpisode_externalLinkKind_check" CHECK (
  "externalLinkKind" IS NULL OR "externalVideoUrl" IS NOT NULL
);
