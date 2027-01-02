import { createApp } from './app.js';
import { env } from './config/env.js';
import { detachedRunner } from './lib/background.js';
import { scheduleDailyCleanup } from './lib/daily-cleanup.js';
import { logger } from './lib/logger.js';
import { createResendMailer } from './lib/mailer.js';
import { prisma } from './lib/prisma.js';
import { createWebPushSender } from './lib/web-push.js';
import { pruneDeletedAccounts } from './modules/auth/deleted-accounts.js';
import { createAnnouncementEmailsService, scheduleAnnouncementEmailsJob } from './modules/auth/announcement-emails.service.js';
import { prunePasswordFailures } from './modules/auth/password-check.js';
import { createRemindersService, scheduleRemindersJob } from './modules/reminders/reminders.service.js';
import { configuredAiSynthesisJob, scheduleAiSynthesisJob } from './modules/ai-synthesis/ai-synthesis.job.js';
import { pruneNotesAccess } from './modules/practice/practice-notes-access.service.js';
import { reportPracticeNoteKeys } from './modules/practice/practice-notes-keys.js';

const mailer = createResendMailer();
const pushSender = createWebPushSender();

const server = createApp({ mailer, pushSender }).listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'API do Faísca no ar');
});

// A lista de contas excluídas some depois do prazo das cópias de segurança (DEC-077).
const stopPrune = scheduleDailyCleanup('Lista de contas excluídas', pruneDeletedAccounts);
// Os horários de quem abriu os registros de sessão somem depois que eles fecham (DEC-196).
const stopNotesPrune = scheduleDailyCleanup('Horários de abertura dos registros de sessão', pruneNotesAccess);
// Os erros de senha com a conta aberta somem 30 dias depois do último (DEC-209).
const stopPasswordPrune = scheduleDailyCleanup('Erros de senha com a conta aberta', prunePasswordFailures);
// Agendador dos lembretes a cada 5 minutos (DEC-006, DEC-089).
const stopReminders = scheduleRemindersJob(createRemindersService(mailer, pushSender));
// IDs de campanhas só são habilitados depois de a novidade estar disponível no front.
const releasedAnnouncements = env.ANNOUNCEMENT_EMAIL_RELEASES.split(',').map((id) => id.trim()).filter(Boolean);
const stopAnnouncementEmails = scheduleAnnouncementEmailsJob(
  createAnnouncementEmailsService(mailer, undefined, releasedAnnouncements),
);
// Síntese com IA (DEC-152): só roda com tudo configurado; desligada, não agenda nada.
const stopAiSynthesis = scheduleAiSynthesisJob(configuredAiSynthesisJob());

// Registros de sessão (DEC-193): acusa no log, já na subida, a falta da chave de algum texto gravado.
reportPracticeNoteKeys().catch((err: unknown) => {
  logger.error({ err }, 'Falha ao conferir as chaves dos registros de sessão');
});

// Encerramento gracioso: o Railway manda SIGTERM a cada deploy.
function shutdown(signal: string) {
  logger.info({ signal }, 'Encerrando a API');
  stopPrune();
  stopNotesPrune();
  stopPasswordPrune();
  stopReminders();
  stopAnnouncementEmails();
  stopAiSynthesis();
  server.close(async () => {
    // E-mails que ainda estão saindo depois da resposta (DEC-073): espera um pouco por eles.
    await detachedRunner.idle(5000);
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
