ALTER TYPE "SharedArea" ADD VALUE 'THOUGHT_ATTACHMENTS';
ALTER TYPE "SharedArea" ADD VALUE 'TENSION_ATTACHMENTS';

CREATE TABLE "RecordAttachment" (
    "id" UUID NOT NULL,
    "thoughtRecordId" UUID,
    "tensionEpisodeId" UUID,
    "caption" VARCHAR(120) NOT NULL DEFAULT '',
    "image" BYTEA NOT NULL,
    "isGif" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RecordAttachment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecordAttachment_one_record_check" CHECK (num_nonnulls("thoughtRecordId", "tensionEpisodeId") = 1)
);
CREATE UNIQUE INDEX "RecordAttachment_thoughtRecordId_key" ON "RecordAttachment"("thoughtRecordId");
CREATE UNIQUE INDEX "RecordAttachment_tensionEpisodeId_key" ON "RecordAttachment"("tensionEpisodeId");
ALTER TABLE "RecordAttachment" ADD CONSTRAINT "RecordAttachment_thoughtRecordId_fkey" FOREIGN KEY ("thoughtRecordId") REFERENCES "ThoughtRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecordAttachment" ADD CONSTRAINT "RecordAttachment_tensionEpisodeId_fkey" FOREIGN KEY ("tensionEpisodeId") REFERENCES "TensionEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ActionVideo" ADD COLUMN "attachmentId" UUID;
CREATE UNIQUE INDEX "ActionVideo_attachmentId_key" ON "ActionVideo"("attachmentId");
ALTER TABLE "ActionVideo" ADD CONSTRAINT "ActionVideo_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "RecordAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ActionVideo" DROP CONSTRAINT "ActionVideo_one_record_check";
ALTER TABLE "ActionVideo" ADD CONSTRAINT "ActionVideo_one_record_check" CHECK (num_nonnulls("actionId", "activityId", "attachmentId") <= 1);
ALTER TABLE "ActionVideo" ADD CONSTRAINT "ActionVideo_attachment_gif_check" CHECK ("attachmentId" IS NULL OR ("isGif" AND NOT "keepAudio"));
