CREATE TABLE "RecordMention" (
    "id" UUID NOT NULL,
    "linkId" UUID NOT NULL,
    "sourceType" "LinkedRecordType" NOT NULL,
    "sourceId" UUID NOT NULL,
    "field" TEXT NOT NULL,
    "offset" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "textHash" CHAR(64) NOT NULL,

    CONSTRAINT "RecordMention_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RecordMention_offset_check" CHECK ("offset" BETWEEN 0 AND 10000),
    CONSTRAINT "RecordMention_order_check" CHECK ("order" BETWEEN 0 AND 49),
    CONSTRAINT "RecordMention_field_check" CHECK (char_length("field") BETWEEN 1 AND 32)
);

CREATE INDEX "RecordMention_linkId_idx" ON "RecordMention"("linkId");
CREATE UNIQUE INDEX "RecordMention_sourceType_sourceId_field_order_key" ON "RecordMention"("sourceType", "sourceId", "field", "order");

ALTER TABLE "RecordMention" ADD CONSTRAINT "RecordMention_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "RecordLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;
