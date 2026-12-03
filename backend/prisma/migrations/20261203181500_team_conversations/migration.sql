-- Conversa dentro do app entre profissional e equipe do Faísca (DEC-156, #183/#410).
-- Migration aditiva: uma conversa por profissional, sem acesso nem ligação a registros clínicos.

CREATE TYPE "TeamMessageSenderRole" AS ENUM ('THERAPIST', 'TEAM');

CREATE TYPE "TeamMessageTopic" AS ENUM ('SUGESTAO', 'PROBLEMA', 'DUVIDA', 'REVISAO_TEXTOS');

CREATE TABLE "TeamConversation" (
    "id" UUID NOT NULL,
    "therapistId" UUID NOT NULL,
    "therapistSeenAt" TIMESTAMP(3),
    "teamSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamConversation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TeamMessage" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "senderRole" "TeamMessageSenderRole" NOT NULL,
    "senderId" UUID,
    "topic" "TeamMessageTopic" NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TeamMessage_body_check" CHECK (char_length("body") BETWEEN 1 AND 2000)
);

CREATE UNIQUE INDEX "TeamConversation_therapistId_key" ON "TeamConversation"("therapistId");

CREATE INDEX "TeamConversation_updatedAt_idx" ON "TeamConversation"("updatedAt");

CREATE INDEX "TeamMessage_conversationId_createdAt_id_idx" ON "TeamMessage"("conversationId", "createdAt", "id");

ALTER TABLE "TeamConversation" ADD CONSTRAINT "TeamConversation_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TeamMessage" ADD CONSTRAINT "TeamMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "TeamConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TeamMessage" ADD CONSTRAINT "TeamMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
