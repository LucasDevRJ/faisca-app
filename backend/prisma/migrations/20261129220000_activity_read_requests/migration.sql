-- "Pedir para ler" nas Atividades (DEC-147). Só aditiva: tabela nova e coluna opcional.

-- CreateTable
CREATE TABLE "ActivityReadRequest" (
    "activityId" UUID NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityReadRequest_pkey" PRIMARY KEY ("activityId")
);

-- AlterTable
ALTER TABLE "ReadMark" ADD COLUMN     "activityId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "ReadMark_therapistId_activityId_key" ON "ReadMark"("therapistId", "activityId");

-- AddForeignKey
ALTER TABLE "ActivityReadRequest" ADD CONSTRAINT "ActivityReadRequest_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadMark" ADD CONSTRAINT "ReadMark_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escrito à mão (o Prisma não gera CHECK): a marca de leitura continua apontando para exatamente um
-- registro, agora também com a atividade. As marcas que já existem têm activityId nulo e passam.
ALTER TABLE "ReadMark" DROP CONSTRAINT "ReadMark_one_record_check";
ALTER TABLE "ReadMark" ADD CONSTRAINT "ReadMark_one_record_check" CHECK (
  num_nonnulls("thoughtRecordId", "tensionEpisodeId", "actionId", "aboutId", "planEntryId", "taskId", "activityId") = 1
);
