-- CreateTable
CREATE TABLE "RecordExternalLink" (
    "id" UUID NOT NULL,
    "thoughtRecordId" UUID,
    "tensionEpisodeId" UUID,
    "position" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "kind" "ExternalLinkKind",
    "sensitive" BOOLEAN NOT NULL DEFAULT false,
    "sensitiveReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecordExternalLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecordExternalLink_thoughtRecordId_position_key" ON "RecordExternalLink"("thoughtRecordId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "RecordExternalLink_tensionEpisodeId_position_key" ON "RecordExternalLink"("tensionEpisodeId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "RecordExternalLink_thoughtRecordId_url_key" ON "RecordExternalLink"("thoughtRecordId", "url");

-- CreateIndex
CREATE UNIQUE INDEX "RecordExternalLink_tensionEpisodeId_url_key" ON "RecordExternalLink"("tensionEpisodeId", "url");

-- AddForeignKey
ALTER TABLE "RecordExternalLink" ADD CONSTRAINT "RecordExternalLink_thoughtRecordId_fkey" FOREIGN KEY ("thoughtRecordId") REFERENCES "ThoughtRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordExternalLink" ADD CONSTRAINT "RecordExternalLink_tensionEpisodeId_fkey" FOREIGN KEY ("tensionEpisodeId") REFERENCES "TensionEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do Zod (DEC-185).
-- Cada link é de exatamente um registro; a posição vai de 0 a 2 (com o único por registro, no
-- máximo 3 links); mesmos limites do link (500) e do motivo (100, só com o aviso) das DEC-180/181.
ALTER TABLE "RecordExternalLink" ADD CONSTRAINT "RecordExternalLink_owner_check" CHECK (
  num_nonnulls("thoughtRecordId", "tensionEpisodeId") = 1
);
ALTER TABLE "RecordExternalLink" ADD CONSTRAINT "RecordExternalLink_position_check" CHECK (
  "position" BETWEEN 0 AND 2
);
ALTER TABLE "RecordExternalLink" ADD CONSTRAINT "RecordExternalLink_url_check" CHECK (
  char_length("url") BETWEEN 1 AND 500 AND "url" LIKE 'https://%'
);
ALTER TABLE "RecordExternalLink" ADD CONSTRAINT "RecordExternalLink_sensitiveReason_check" CHECK (
  "sensitiveReason" IS NULL OR ("sensitive" AND char_length("sensitiveReason") BETWEEN 1 AND 100)
);

-- Copia o link que já existe em cada registro para a posição 0, com o tipo, o aviso e o motivo.
-- As colunas antigas ficam até o PR de limpeza, que copia de novo o que tiver sobrado nelas.
INSERT INTO "RecordExternalLink" ("id", "thoughtRecordId", "position", "url", "kind", "sensitive", "sensitiveReason", "createdAt")
SELECT gen_random_uuid(), "id", 0, "externalVideoUrl", "externalLinkKind", "externalLinkSensitive", "externalLinkSensitiveReason", "createdAt"
FROM "ThoughtRecord"
WHERE "externalVideoUrl" IS NOT NULL;

INSERT INTO "RecordExternalLink" ("id", "tensionEpisodeId", "position", "url", "kind", "sensitive", "sensitiveReason", "createdAt")
SELECT gen_random_uuid(), "id", 0, "externalVideoUrl", "externalLinkKind", "externalLinkSensitive", "externalLinkSensitiveReason", "createdAt"
FROM "TensionEpisode"
WHERE "externalVideoUrl" IS NOT NULL;
