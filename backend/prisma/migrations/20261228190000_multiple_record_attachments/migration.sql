-- Preserva cada anexo e seus identificadores. A cota passa a ser conferida sob lock da conta.
DROP INDEX "RecordAttachment_thoughtRecordId_key";
DROP INDEX "RecordAttachment_tensionEpisodeId_key";
CREATE INDEX "RecordAttachment_thoughtRecordId_createdAt_idx" ON "RecordAttachment"("thoughtRecordId", "createdAt");
CREATE INDEX "RecordAttachment_tensionEpisodeId_createdAt_idx" ON "RecordAttachment"("tensionEpisodeId", "createdAt");

ALTER TABLE "ActivityPhoto" ADD COLUMN "caption" VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN "sensitive" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sensitiveReason" VARCHAR(100),
  ADD CONSTRAINT "ActivityPhoto_sensitiveReason_check" CHECK ("sensitive" OR "sensitiveReason" IS NULL);

ALTER TABLE "RecordAttachment" ADD COLUMN "activityId" UUID,
  ADD COLUMN "posterAvailable" BOOLEAN NOT NULL DEFAULT true,
  ALTER COLUMN "image" DROP NOT NULL,
  DROP CONSTRAINT "RecordAttachment_one_record_check";
ALTER TABLE "RecordAttachment" ADD CONSTRAINT "RecordAttachment_one_record_check"
  CHECK (num_nonnulls("thoughtRecordId", "tensionEpisodeId", "activityId") = 1),
  ADD CONSTRAINT "RecordAttachment_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "RecordAttachment_activity_gif_check" CHECK ("activityId" IS NULL OR "isGif"),
  ADD CONSTRAINT "RecordAttachment_image_check" CHECK ("image" IS NOT NULL OR ("activityId" IS NOT NULL AND "isGif"));
CREATE INDEX "RecordAttachment_activityId_createdAt_idx" ON "RecordAttachment"("activityId", "createdAt");

-- GIFs antigos continuam no trabalho original até o novo serviço precisar liberar o espaço
-- de vídeo. Assim nem o upload nem a conversão que estiverem em andamento são interrompidos.
