-- CreateTable
CREATE TABLE "SessionPriority" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "markedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "thoughtRecordId" UUID,
    "tensionEpisodeId" UUID,
    "actionId" UUID,
    "aboutId" UUID,
    "planEntryId" UUID,
    "taskId" UUID,
    "activityId" UUID,

    CONSTRAINT "SessionPriority_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SessionPriority_userId_markedAt_idx" ON "SessionPriority"("userId", "markedAt");

CREATE INDEX "SessionPriority_thoughtRecordId_idx" ON "SessionPriority"("thoughtRecordId");
CREATE INDEX "SessionPriority_tensionEpisodeId_idx" ON "SessionPriority"("tensionEpisodeId");
CREATE INDEX "SessionPriority_actionId_idx" ON "SessionPriority"("actionId");
CREATE INDEX "SessionPriority_aboutId_idx" ON "SessionPriority"("aboutId");
CREATE INDEX "SessionPriority_planEntryId_idx" ON "SessionPriority"("planEntryId");
CREATE INDEX "SessionPriority_taskId_idx" ON "SessionPriority"("taskId");
CREATE INDEX "SessionPriority_activityId_idx" ON "SessionPriority"("activityId");

-- AddForeignKey
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_thoughtRecordId_fkey" FOREIGN KEY ("thoughtRecordId") REFERENCES "ThoughtRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_tensionEpisodeId_fkey" FOREIGN KEY ("tensionEpisodeId") REFERENCES "TensionEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "BehavioralAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_aboutId_fkey" FOREIGN KEY ("aboutId") REFERENCES "PatientAbout"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_planEntryId_fkey" FOREIGN KEY ("planEntryId") REFERENCES "PlanEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "HomeworkTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A marca aponta para exatamente um registro (DEC-153).
ALTER TABLE "SessionPriority" ADD CONSTRAINT "SessionPriority_one_record_check"
CHECK (num_nonnulls("thoughtRecordId", "tensionEpisodeId", "actionId", "aboutId", "planEntryId", "taskId", "activityId") = 1);
