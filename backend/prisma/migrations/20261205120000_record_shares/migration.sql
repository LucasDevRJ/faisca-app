CREATE TABLE "RecordShare" (
    "id" UUID NOT NULL,
    "linkId" UUID NOT NULL,
    "recordType" "LinkedRecordType" NOT NULL,
    "recordId" UUID NOT NULL,

    CONSTRAINT "RecordShare_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RecordShare_recordType_recordId_idx" ON "RecordShare"("recordType", "recordId");
CREATE UNIQUE INDEX "RecordShare_linkId_recordType_recordId_key" ON "RecordShare"("linkId", "recordType", "recordId");

ALTER TABLE "RecordShare" ADD CONSTRAINT "RecordShare_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "TherapistLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;
