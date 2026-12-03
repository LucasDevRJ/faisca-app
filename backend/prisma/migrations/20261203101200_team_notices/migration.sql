-- CreateTable
CREATE TABLE "TeamNotice" (
    "id" UUID NOT NULL,
    "authorId" UUID,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamNoticeSeen" (
    "noticeId" UUID NOT NULL,
    "therapistId" UUID NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamNoticeSeen_pkey" PRIMARY KEY ("noticeId","therapistId")
);

-- CreateIndex
CREATE INDEX "TeamNotice_createdAt_idx" ON "TeamNotice"("createdAt");

-- CreateIndex
CREATE INDEX "TeamNoticeSeen_therapistId_idx" ON "TeamNoticeSeen"("therapistId");

-- AddForeignKey
ALTER TABLE "TeamNotice" ADD CONSTRAINT "TeamNotice_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamNoticeSeen" ADD CONSTRAINT "TeamNoticeSeen_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "TeamNotice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamNoticeSeen" ADD CONSTRAINT "TeamNoticeSeen_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): segunda linha de defesa, além do Zod (DEC-154).
ALTER TABLE "TeamNotice" ADD CONSTRAINT "TeamNotice_body_check" CHECK (
  char_length("body") BETWEEN 1 AND 2000
);
