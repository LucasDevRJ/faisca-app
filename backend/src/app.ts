import cookieParser from 'cookie-parser';
import { configuredHelpProvider } from './modules/help-assistant/help-config.js';
import { createHelpAssistantRoutes } from './modules/help-assistant/help-assistant.routes.js';
import { configuredTextReviewProvider, type TextReviewProvider } from './modules/ai-text-review/ai-text-review.provider.js';
import { createAiTextReviewRoutes } from './modules/ai-text-review/ai-text-review.routes.js';
import type { TextReviewLimits } from './modules/ai-text-review/ai-text-review.service.js';
import { createAiSynthesisRoutes } from './modules/ai-synthesis/ai-synthesis.routes.js';
import { configuredJourneyProvider, type JourneyProvider } from './modules/ai-journey/ai-journey.provider.js';
import { createAiJourneyRoutes } from './modules/ai-journey/ai-journey.routes.js';
import type { HelpProvider } from './modules/help-assistant/help-provider.js';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { runDetached, type RunAfterResponse } from './lib/background.js';
import { logger } from './lib/logger.js';
import { createPrivateFileStore, readPrivateFileStorageConfig } from './lib/private-file-store.js';
import type { ActionVideoProcessingStore } from './lib/action-video-processing.js';
import { createResendMailer, type Mailer } from './lib/mailer.js';
import { createWebPushSender, type PushSender } from './lib/web-push.js';
import { createSecurityAlerts, securityAlertsMiddleware, type SecurityAlerts } from './lib/security-alerts.js';
import { errorHandler } from './middlewares/error-handler.js';
import { notFound } from './middlewares/not-found.js';
import { createActivitiesRoutes } from './modules/activities/activities.routes.js';
import { createAppointmentsRoutes } from './modules/appointments/appointments.routes.js';
import { createAuthRoutes } from './modules/auth/auth.routes.js';
import { createPasswordCheck } from './modules/auth/password-check.js';
import { createLinksRoutes } from './modules/links/links.routes.js';
import { createProfileRoutes } from './modules/profile/profile.routes.js';
import { createRemindersRoutes } from './modules/reminders/reminders.routes.js';
import { createTensionEpisodesRoutes } from './modules/tension-episodes/tension-episodes.routes.js';
import { createAboutMeRoutes } from './modules/about-me/about-me.routes.js';
import { createPlansRoutes } from './modules/plans/plans.routes.js';
import { createSummaryRoutes } from './modules/summary/summary.routes.js';
import { createActionsRoutes } from './modules/actions/actions.routes.js';
import { createRecordAttachmentRoutes } from './modules/record-attachments/record-attachments.routes.js';
import { createActionVideosService } from './modules/actions/action-videos.service.js';
import { createTherapistRoutes } from './modules/therapist/therapist.routes.js';
import { createNoticesRoutes } from './modules/notices/notices.routes.js';
import { createTeamNoticesRoutes } from './modules/team-notices/team-notices.routes.js';
import { createTeamConversationsRoutes } from './modules/team-conversations/team-conversations.routes.js';
import { createPracticeRoutes } from './modules/practice/practice.routes.js';
import { createReadMarksRoutes } from './modules/read-marks/read-marks.routes.js';
import { createReadReceiptsRoutes } from './modules/read-receipts/read-receipts.routes.js';
import { createThoughtRecordsRoutes } from './modules/thought-records/thought-records.routes.js';
import { createTasksRoutes } from './modules/tasks/tasks.routes.js';
import { createDailyCheckInsRoutes } from './modules/daily-check-ins/daily-check-ins.routes.js';
import { createMedicationsRoutes } from './modules/medications/medications.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { createRecordLinksRoutes } from './modules/record-links/record-links.routes.js';
import { createRecordSharesRoutes } from './modules/record-shares/record-shares.routes.js';
import { createRecordSearchRoutes } from './modules/record-search/record-search.routes.js';
import { createCycleReportRoutes } from './modules/cycle-report/cycle-report.routes.js';
import { createSessionPrioritiesRoutes } from './modules/session-priorities/session-priorities.routes.js';
import { createCommunityRoutes } from './modules/community/community.routes.js';
import { createMessagesRoutes } from './modules/messages/messages.routes.js';
import { createTipsRoutes } from './modules/tips/tips.routes.js';
import { createFavoritePhrasesRoutes } from './modules/favorite-phrases/favorite-phrases.routes.js';
import { createAccountExportRoutes } from './modules/account-export/account-export.routes.js';
import { createTwoFactorService } from './modules/two-factor/two-factor.service.js';

export type AppDependencies = {
  helpProvider?: HelpProvider;
  textReviewProvider?: TextReviewProvider;
  textReviewLimits?: TextReviewLimits;
  // Os testes passam um mailer em memória; em dev e produção é o Resend.
  mailer?: Mailer;
  // Os testes passam um pushSender em memória; em dev e produção é o Web Push (VAPID).
  pushSender?: PushSender;
  // Os testes que leem o e-mail logo depois da requisição rodam o trabalho antes de responder (DEC-073).
  runAfterResponse?: RunAfterResponse;
  actionVideoStorage?: ActionVideoProcessingStore;
  recordAttachmentStorage?: ActionVideoProcessingStore;
  activityVideoStorage?: ActionVideoProcessingStore;
  // Os testes passam contadores com relógio próprio; em dev e produção, um por app (DEC-141).
  securityAlerts?: SecurityAlerts;
  // Síntese com IA (DEC-152): o consentimento e a leitura só valem com a funcionalidade ligada.
  aiSynthesisEnabled?: boolean;
  // Minha jornada com IA (DEC-173): leitura longitudinal sob demanda do paciente.
  aiJourneyEnabled?: boolean;
  journeyProvider?: JourneyProvider | null;
  aiJourneyMonthlyLimit?: number;
  aiJourneyClock?: () => Date;
  // Relógio opcional para testes da regra "uma dica por dia" (DEC-163).
  tipsClock?: () => Date;
};

// O app fica separado do server.ts para os testes usarem o Supertest sem abrir porta.
export function createApp({
  helpProvider = configuredHelpProvider(),
  textReviewProvider = configuredTextReviewProvider(),
  textReviewLimits,
  mailer = createResendMailer(),
  pushSender = createWebPushSender(),
  runAfterResponse = runDetached,
  actionVideoStorage = env.ACTION_VIDEOS_ENABLED === 'true'
    ? createPrivateFileStore(readPrivateFileStorageConfig(process.env))
    : undefined,
  activityVideoStorage = env.ACTIVITY_VIDEOS_ENABLED === 'true'
    ? actionVideoStorage ?? createPrivateFileStore(readPrivateFileStorageConfig(process.env))
    : undefined,
  recordAttachmentStorage = env.RECORD_ATTACHMENTS_ENABLED === 'true'
    ? activityVideoStorage ?? actionVideoStorage ?? createPrivateFileStore(readPrivateFileStorageConfig(process.env))
    : undefined,
  securityAlerts,
  aiSynthesisEnabled = env.AI_SYNTHESIS_ENABLED === 'true',
  aiJourneyEnabled = env.AI_JOURNEY_ENABLED === 'true',
  journeyProvider = configuredJourneyProvider(),
  aiJourneyMonthlyLimit = env.AI_JOURNEY_MONTHLY_LIMIT,
  aiJourneyClock,
  tipsClock,
}: AppDependencies = {}) {
  const app = express();
  const actionVideos = actionVideoStorage ? createActionVideosService(actionVideoStorage) : undefined;
  const activityVideos = activityVideoStorage ? createActionVideosService(activityVideoStorage, 'activity') : undefined;

  // Número de proxies na frente da API (DEC-023). Mantém req.ip, usado no rate limit,
  // com o IP real de quem fez a requisição.
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  // Para acertar o TRUST_PROXY_HOPS no deploy (DEC-037): com LOG_LEVEL=debug, mostra quantos
  // endereços chegam no X-Forwarded-For. Só a contagem, nunca os IPs.
  app.use((req, _res, next) => {
    if (logger.isLevelEnabled('debug')) {
      const header = req.headers['x-forwarded-for'];
      const entries = typeof header === 'string' ? header.split(',').length : 0;
      logger.debug({ xForwardedForEntries: entries, trustProxyHops: env.TRUST_PROXY_HOPS }, 'Proxies na frente da API');
    }
    next();
  });

  // Alertas de segurança (DEC-141): contam 401 do login, 403, 429 e 500 depois de cada resposta.
  app.use(securityAlertsMiddleware(securityAlerts ?? createSecurityAlerts({ mailer })));
  app.use(helmet());
  // As respostas trazem registros de terapia: nada fica guardado no aparelho nem em proxies
  // (DEC-073). Quem precisa de outro valor, como a foto de perfil, troca na própria rota.
  // Logo no começo, para valer também nos erros do CORS e do express.json.
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  // credentials: true porque a autenticação usa cookie httpOnly (DEC-010).
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use(healthRoutes);
  app.use(createHelpAssistantRoutes(helpProvider));
  // Revisão leve opcional com IA nos textos do paciente (DEC-160), começa desligada.
  app.use(createAiTextReviewRoutes(textReviewProvider, textReviewLimits));
  const passwordCheck = createPasswordCheck({ mailer, pushSender, runAfterResponse });
  const twoFactorService = createTwoFactorService(mailer);
  app.use(createAuthRoutes(mailer, runAfterResponse, passwordCheck, pushSender, twoFactorService));
  app.use(createAccountExportRoutes(twoFactorService, passwordCheck, {
    action: actionVideoStorage ?? activityVideoStorage ?? recordAttachmentStorage,
    activity: activityVideoStorage ?? actionVideoStorage ?? recordAttachmentStorage,
    attachment: recordAttachmentStorage ?? activityVideoStorage ?? actionVideoStorage,
  }));
  // Dicas discretas de recursos do app (DEC-163, issue #153).
  app.use(createTipsRoutes(tipsClock));
  app.use(createFavoritePhrasesRoutes());
  app.use(createActivitiesRoutes(activityVideos));
  app.use(createAppointmentsRoutes());
  app.use(createThoughtRecordsRoutes());
  app.use(createTensionEpisodesRoutes());
  if (recordAttachmentStorage || activityVideoStorage) app.use(createRecordAttachmentRoutes(recordAttachmentStorage, false, activityVideoStorage));
  app.use(createActionsRoutes(actionVideos));
  app.use(createAboutMeRoutes());
  app.use(createPlansRoutes());
  app.use(createTasksRoutes());
  app.use(createDailyCheckInsRoutes());
  app.use(createMedicationsRoutes());
  app.use(createRecordLinksRoutes());
  app.use(createRecordSharesRoutes());
  app.use(createRecordSearchRoutes());
  app.use(createCycleReportRoutes());
  app.use(createSessionPrioritiesRoutes());
  app.use(createCommunityRoutes());
  app.use(createMessagesRoutes(mailer, pushSender, runAfterResponse));
  app.use(createSummaryRoutes());
  app.use(createLinksRoutes(mailer, aiSynthesisEnabled, aiJourneyEnabled));
  // Síntese com IA (DEC-152): o consentimento do paciente, por vínculo.
  app.use(createAiSynthesisRoutes(aiSynthesisEnabled));
  // Minha jornada com IA (DEC-173): leitura longitudinal sob demanda do paciente.
  app.use(
    createAiJourneyRoutes({
      enabled: aiJourneyEnabled,
      provider: journeyProvider,
      monthlyLimit: aiJourneyMonthlyLimit,
      now: aiJourneyClock,
    }),
  );
  app.use(createProfileRoutes(mailer));
  app.use(createRemindersRoutes(mailer, pushSender));
  app.use(createTherapistRoutes(actionVideos, activityVideos, aiSynthesisEnabled, aiJourneyEnabled, recordAttachmentStorage, activityVideoStorage));
  // Marcas de leitura da terapeuta (DEC-057), num prefixo próprio, fora do só leitura.
  app.use(createReadMarksRoutes());
  app.use(createReadReceiptsRoutes());
  // Mural de avisos (DEC-079): escritas da terapeuta só no próprio aviso, fora de /therapist/patients.
  app.use(createNoticesRoutes());
  // Mural da equipe do Faísca (DEC-155): avisos de mão única para profissionais; exige 2FA na equipe.
  app.use(createTeamNoticesRoutes());
  // Conversa dentro do app entre profissional e equipe do Faísca (DEC-156): exige aceite da área na
  // profissional e TEAM_SUPPORT_EMAILS + 2FA na equipe, sem acesso a registros clínicos.
  app.use(createTeamConversationsRoutes(mailer, pushSender, runAfterResponse));
  app.use('/practice', createPracticeRoutes({ mailer, runAfterResponse, passwordCheck }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
