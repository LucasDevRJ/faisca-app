import { createTasksService, taskForProfessional } from '../tasks/tasks.service.js';
import { Router, type RequestHandler } from 'express';
import {
  getPatientLink,
  onlyReads,
  requireActiveLink,
  requireAnySharedArea,
  requirePatientPrivacy,
  requireSharedArea,
} from '../../middlewares/require-patient-access.js';
import { getAuthUser, requireAuth } from '../../middlewares/require-auth.js';
import { createRateLimit, createRecordWriteLimit } from '../../middlewares/rate-limit.js';
import { requirePrivacy } from '../../middlewares/require-privacy.js';
import { requireTherapist } from '../../middlewares/require-therapist.js';
import { AppError } from '../../errors/app-error.js';
import { createAboutMeService } from '../about-me/about-me.service.js';
import { createDailyCheckInsController } from '../daily-check-ins/daily-check-ins.controller.js';
import { createMedicationsController } from '../medications/medications.controller.js';
import { createRecordLinksController } from '../record-links/record-links.controller.js';
import { createRecordLinksService } from '../record-links/record-links.service.js';
import { createActionsController } from '../actions/actions.controller.js';
import { createActionsService } from '../actions/actions.service.js';
import { createActionVideosController } from '../actions/action-videos.controller.js';
import type { createActionVideosService } from '../actions/action-videos.service.js';
import { createActivitiesController } from '../activities/activities.controller.js';
import { createActivitiesService } from '../activities/activities.service.js';
import { createAppointmentsService } from '../appointments/appointments.service.js';
import { createPlansService } from '../plans/plans.service.js';
import { createProfileController } from '../profile/profile.controller.js';
import { createProfileService } from '../profile/profile.service.js';
import { createReadMarksService } from '../read-marks/read-marks.service.js';
import { createSummaryController } from '../summary/summary.controller.js';
import { createSummaryService } from '../summary/summary.service.js';
import { createTensionEpisodesService } from '../tension-episodes/tension-episodes.service.js';
import { createThoughtRecordsService } from '../thought-records/thought-records.service.js';
import { createTherapistController } from './therapist.controller.js';
import { createTherapistService } from './therapist.service.js';
import { createRecordSearchController } from '../record-search/record-search.controller.js';
import { cycleReportController } from '../cycle-report/cycle-report.controller.js';
import { createAiSynthesisController } from '../ai-synthesis/ai-synthesis.controller.js';
import { createAiSynthesisService } from '../ai-synthesis/ai-synthesis.service.js';
import { createAiJourneyController } from '../ai-journey/ai-journey.controller.js';
import { createAiJourneyService } from '../ai-journey/ai-journey.service.js';
import { createRecordAttachmentRoutes } from '../record-attachments/record-attachments.routes.js';
import type { ActionVideoProcessingStore } from '../../lib/action-video-processing.js';
import { sessionPrioritiesController } from '../session-priorities/session-priorities.controller.js';

// Visão da terapeuta (SPEC, "Visão da terapeuta"; DEC-033). Tudo sob o mesmo prefixo, que
// passa pela mesma cadeia: leitura (com a exceção POST de criação de plano) → sessão → perfil → vínculo.
const PREFIX = '/therapist/patients/:patientId';

const requirePsychologistForPlanCreation: RequestHandler = (_req, res, next) => {
  if (getPatientLink(res).kind !== 'PSICOLOGIA') {
    throw new AppError(403, 'FORBIDDEN', 'Você não tem acesso aos registros deste paciente.');
  }
  next();
};

export function createTherapistRoutes(
  actionVideos?: ReturnType<typeof createActionVideosService>,
  activityVideos?: ReturnType<typeof createActionVideosService>,
  aiSynthesisEnabled = false,
  aiJourneyEnabled = false,
  recordAttachmentStorage?: ActionVideoProcessingStore,
  activityAttachmentStorage?: ActionVideoProcessingStore,
) {
  const activities = createActivitiesService();
  const thoughtRecords = createThoughtRecordsService();
  const tensionEpisodes = createTensionEpisodesService();
  const actions = createActionsService();
  const aboutMe = createAboutMeService();
  const plans = createPlansService();
  const controller = createTherapistController(
    createTherapistService(
      activities,
      createAppointmentsService(),
      thoughtRecords,
      tensionEpisodes,
      actions,
      createReadMarksService(thoughtRecords, tensionEpisodes, actions, aboutMe, plans, activities),
      aboutMe,
      plans,
    ),
  );
  const profile = createProfileController(createProfileService());
  const recordLinks = createRecordLinksController(createRecordLinksService());
  const recordSearch = createRecordSearchController();
  const router = Router();

  // router.use com o prefixo pega também caminhos que não existem: um POST em qualquer
  // lugar embaixo dele é 403, e não 404.
  router.use(PREFIX, onlyReads, requireAuth, requireTherapist, requireActiveLink);
  if (recordAttachmentStorage || activityAttachmentStorage) router.use(createRecordAttachmentRoutes(recordAttachmentStorage, true, activityAttachmentStorage));

  // Cada área pede, além do vínculo, que o paciente a tenha liberado para esta profissional (DEC-097).
  // O resumo e a foto não: são o nome, o e-mail e a foto, e a agenda do resumo some sem a área.
  router.get(PREFIX, controller.summary);
  router.get(`${PREFIX}/activities`, requireSharedArea('ACTIVITIES'), controller.activities);
  // Ciclo da consulta (DEC-049): só dias, como o resumo, sem pedir o aceite da agenda, mas com a
  // agenda liberada pelo paciente.
  router.get(`${PREFIX}/cycle`, requireSharedArea('APPOINTMENTS'), controller.cycle);
  const cycleReport = cycleReportController(true);
  router.get(`${PREFIX}/records/cycle-report`, requireSharedArea('APPOINTMENTS'), cycleReport.options);
  router.get(`${PREFIX}/records/cycle-report/pdf`, requireSharedArea('APPOINTMENTS'), createRateLimit({ windowMinutes: 1, limit: 5, key: 'user' }), cycleReport.download);
  // RPD (DEC-039), episódios de tensão (DEC-042) e agenda com motivos e pausas (DEC-045): a
  // terapeuta também precisa ter aceitado uma versão do aviso de privacidade que fale deles.
  router.get(
    `${PREFIX}/appointments`,
    requireSharedArea('APPOINTMENTS'),
    requirePrivacy('appointmentSchedule'),
    controller.appointments,
  );
  router.get(
    `${PREFIX}/thought-records`,
    requireSharedArea('THOUGHT_RECORDS'),
    requirePrivacy('thoughtRecords'),
    controller.thoughtRecords,
  );
  router.get(
    `${PREFIX}/tension-episodes`,
    requireSharedArea('TENSION_EPISODES'),
    requirePrivacy('tensionEpisodes'),
    controller.tensionEpisodes,
  );
  // Ação (DEC-051): também pede o aceite da versão do aviso que a cita.
  router.get(`${PREFIX}/actions`, requireSharedArea('ACTIONS'), requirePrivacy('actions'), controller.actions);
  // Fotos da Ação (DEC-064): o aceite da Ação e o das fotos.
  router.get(
    `${PREFIX}/actions/:actionId/photos/:photoId`,
    requireSharedArea('ACTIONS', 'ACTION_PHOTOS'),
    requirePrivacy('actions'),
    requirePrivacy('actionPhotos'),
    createActionsController(actions).therapistPhoto,
  );
  if (actionVideos) {
    const video = createActionVideosController(actionVideos);
    const videoAccess = [
      requireSharedArea('ACTIONS', 'ACTION_VIDEOS'),
      requirePrivacy('actionVideos'),
      requirePatientPrivacy('actionVideos'),
    ];
    router.get(`${PREFIX}/actions/:actionId/video`, ...videoAccess, video.professionalStatus);
    router.get(`${PREFIX}/actions/:actionId/video/play`, ...videoAccess, video.professionalPlayback);
  }
  // Fotos das atividades (DEC-103): as atividades e a caixa das fotos liberadas, e o aceite da versão
  // do aviso que as cita.
  router.get(
    `${PREFIX}/activities/:activityId/photos/:photoId`,
    requireSharedArea('ACTIVITIES', 'ACTIVITY_PHOTOS'),
    requirePrivacy('activityPhotos'),
    requirePatientPrivacy('activityPhotos'),
    createActivitiesController(activities).therapistPhoto,
  );
  router.get(
    `${PREFIX}/activities/:activityId/photos`,
    requireSharedArea('ACTIVITIES', 'ACTIVITY_PHOTOS'),
    requirePrivacy('activityPhotos'),
    requirePatientPrivacy('activityPhotos'),
    requirePrivacy('activityAttachmentMetadata'),
    createActivitiesController(activities).listTherapistPhotos,
  );
  router.get(
    `${PREFIX}/activities/:activityId/photos/:photoId/caption`,
    requireSharedArea('ACTIVITIES', 'ACTIVITY_PHOTOS'),
    requirePrivacy('activityPhotos'),
    requirePatientPrivacy('activityPhotos'),
    requirePrivacy('activityAttachmentMetadata'),
    requirePatientPrivacy('activityAttachmentMetadata'),
    createActivitiesController(activities).therapistPhotoCaption,
  );
  if (activityVideos) {
    const video = createActionVideosController(activityVideos, 'activityId');
    const access = [
      requireSharedArea('ACTIVITIES', 'ACTIVITY_VIDEOS'),
      requirePrivacy('activityVideos'),
      requirePatientPrivacy('activityVideos'),
    ];
    router.get(`${PREFIX}/activities/:activityId/video`, ...access, video.professionalStatus);
    router.get(`${PREFIX}/activities/:activityId/video/play`, ...access, video.professionalPlayback);
    const onlyVideo = createActionVideosController(activityVideos, 'activityId', true);
    router.get(`${PREFIX}/activities/:activityId/video-only`, ...access, onlyVideo.professionalStatus);
    router.get(`${PREFIX}/activities/:activityId/video-only/play`, ...access, onlyVideo.professionalPlayback);
  }
  // "Sobre mim" do paciente (DEC-081): também pede o aceite da versão do aviso que o cita.
  router.get(`${PREFIX}/about-me`, requireSharedArea('ABOUT_ME'), requirePrivacy('aboutMe'), controller.aboutMe);
  // Meus Planos (DEC-094): os planos e os registros de cada um, com o aceite da versão que os cita.
  router.get(`${PREFIX}/plans`, requireSharedArea('PLANS'), requirePrivacy('plans'), controller.plans);
  // Única escrita de dado do paciente pela psicóloga (DEC-102): cria o plano sob o dono paciente.
  router.post(
    `${PREFIX}/plans`,
    requirePsychologistForPlanCreation,
    requireSharedArea('PLANS'),
    requirePrivacy('plans'),
    requirePatientPrivacy('plans'),
    createRecordWriteLimit(),
    controller.createPlan,
  );
  router.get(
    `${PREFIX}/plans/:planId/entries`,
    requireSharedArea('PLANS'),
    requirePrivacy('plans'),
    controller.planEntries,
  );
  // Resumo do período (DEC-100): junta várias áreas, como os não lidos. Cada bloco só entra com a área
  // liberada pelo paciente e o aceite dela, conferidos no controller; o fechado vem como null.
  router.get(`${PREFIX}/period-summary`, createSummaryController(createSummaryService()).patient);
  // Síntese com IA (DEC-152): só leitura. A psicóloga também precisa do aceite do aviso que a cita; o
  // service confere a funcionalidade, o tipo do vínculo, o consentimento e o aceite do paciente.
  router.get(
    `${PREFIX}/ai-synthesis`,
    requirePrivacy('aiSynthesis'),
    createAiSynthesisController(createAiSynthesisService(aiSynthesisEnabled)).listForTherapist,
  );
  // Minha jornada com IA compartilhada pelo paciente (DEC-174): só leitura, só psicóloga,
  // filtrada pelas áreas liberadas no vínculo.
  router.get(
    `${PREFIX}/ai-journey`,
    requirePrivacy('aiJourneyShare'),
    createAiJourneyController(
      createAiJourneyService({ enabled: aiJourneyEnabled, provider: null, monthlyLimit: 0 }),
    ).listForTherapist,
  );
  // Foto de perfil do paciente (DEC-061): dado pessoal, não de saúde, sem aceite próprio.
  router.get(`${PREFIX}/avatar`, profile.patientAvatar);
  // Não lidos (DEC-057): o aceite é conferido por área dentro do service. Escrever as marcas fica
  // em /therapist/read-marks (read-marks.routes.ts), fora deste prefixo só leitura.
  router.get(`${PREFIX}/tasks`, requireSharedArea('TASKS'), requirePrivacy('tasks'), async (req, res) => {
    const link = getPatientLink(res);
    const tasks = await createTasksService().list(String(req.params.patientId));
    const marks = createReadMarksService(thoughtRecords, tensionEpisodes, actions, aboutMe, plans, activities);
    res.json({ tasks: await marks.withReadStatus(getAuthUser(req).id, 'TASK', tasks.map((task) => taskForProfessional(task, link.sharedAreas))) });
  });
  // Sono, humor e remédio (DEC-107): pede uma das duas caixas. O controller confere o aceite dela por
  // caixa e tira o que a caixa fechada (ou sem aceite) mostraria.
  router.get(
    `${PREFIX}/daily-check-ins`,
    requireAnySharedArea('SLEEP_MOOD', 'MEDICATION'),
    createDailyCheckInsController().patient,
  );
  // Remédios e o que sinto (DEC-114): caixa própria e o aceite da versão do aviso que os cita.
  router.get(
    `${PREFIX}/medications`,
    requireSharedArea('MEDICATIONS'),
    requirePrivacy('medications'),
    createMedicationsController().patient,
  );
  router.get(`${PREFIX}/unread`, controller.unread);
  router.get(`${PREFIX}/session-priorities`, sessionPrioritiesController.therapist);
  router.get(`${PREFIX}/record-links`, requireAnySharedArea(
    'ACTIVITIES', 'THOUGHT_RECORDS', 'TENSION_EPISODES', 'ACTIONS', 'PLANS', 'TASKS', 'SLEEP_MOOD', 'MEDICATION',
  ), recordLinks.therapistList);
  // Busca só de leitura: o POST mantém o termo fora da URL. O service limita cada resultado às
  // áreas compartilhadas e aos aceites de privacidade das duas pessoas (Issue #152).
  router.post(`${PREFIX}/records/search`, requireAnySharedArea(
    'ACTIVITIES', 'THOUGHT_RECORDS', 'TENSION_EPISODES', 'ACTIONS', 'ABOUT_ME', 'PLANS', 'TASKS', 'SLEEP_MOOD', 'MEDICATION',
  ), recordSearch.therapist);

  return router;
}
