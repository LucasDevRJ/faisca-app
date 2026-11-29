import type { AboutMeService } from '../about-me/about-me.service.js';
import { addDays, todayInAppZone } from '../../lib/dates.js';
import { prisma } from '../../lib/prisma.js';
import type { ListActionsQuery } from '../actions/actions.schema.js';
import type { ActionsService } from '../actions/actions.service.js';
import type { ActivitiesService } from '../activities/activities.service.js';
import type { ListActivitiesQuery } from '../activities/activities.schema.js';
import type { CycleQuery, ListAppointmentsQuery } from '../appointments/appointments.schema.js';
import type { AppointmentsService } from '../appointments/appointments.service.js';
import type { Session } from '../appointments/sessions.js';
import type { CreatePlanInput, ListPlanEntriesQuery } from '../plans/plans.schema.js';
import type { PlansService } from '../plans/plans.service.js';
import type { ListTensionEpisodesQuery } from '../tension-episodes/tension-episodes.schema.js';
import type { TensionEpisodesService } from '../tension-episodes/tension-episodes.service.js';
import type { ReadMarksService } from '../read-marks/read-marks.service.js';
import type { UnreadQuery } from '../read-marks/read-marks.schema.js';
import type { SharedArea } from '../../generated/prisma/client.js';
import type { PatientLinkAccess } from '../../middlewares/require-patient-access.js';
import { actionForProfessional, activityForProfessional, thoughtForProfessional } from '../../lib/shared-areas.js';
import type { ListThoughtRecordsQuery } from '../thought-records/thought-records.schema.js';
import type { ThoughtRecordsService } from '../thought-records/thought-records.service.js';
import { avatarVersion } from '../profile/profile.service.js';

// No resumo, só quando e de que tipo: o motivo de uma remarcada fica na rota da agenda, que pede o
// aceite da 2026-10.4 (DEC-045).
function withoutReason(session: Session | null) {
  return session && { date: session.date, time: session.time, kind: session.kind };
}

export type Highlight = {
  from: string;
  to: string;
  // Por que esse período: a semana antes da próxima consulta ou, sem ela, os últimos 7 dias.
  reason: 'NEXT_APPOINTMENT' | 'LAST_7_DAYS';
};

// SPEC ("Destaque"), DEC-033: os 7 dias antes da próxima consulta, sem o dia dela.
// Sem próxima consulta, os últimos 7 dias até hoje. Função pura, para testar as bordas sem banco.
export function highlightWindow(nextAppointment: string | null, today: string): Highlight {
  if (nextAppointment) {
    return { from: addDays(nextAppointment, -7), to: addDays(nextAppointment, -1), reason: 'NEXT_APPOINTMENT' };
  }
  return { from: addDays(today, -6), to: today, reason: 'LAST_7_DAYS' };
}

// As consultas da terapeuta ficam atrás do requireActiveLink; a única escrita é criar um plano
// autorizado pela rota. Reaproveita os services do paciente para as regras e formatos ficarem num lugar só.
export function createTherapistService(
  activities: ActivitiesService,
  appointments: AppointmentsService,
  thoughtRecords: ThoughtRecordsService,
  tensionEpisodes: TensionEpisodesService,
  actions: ActionsService,
  readMarks: ReadMarksService,
  aboutMe: AboutMeService,
  plans: PlansService,
) {
  return {
    // A agenda do resumo (última e próxima consulta, situação e pausa) só vai com a área da agenda
    // liberada pelo paciente para esta profissional (DEC-097); sem ela, vem vazia. O tipo e as áreas
    // vão junto, para a tela mostrar só as abas liberadas.
    async summary(therapistId: string, patientId: string, access: PatientLinkAccess) {
      const link = await prisma.therapistLink.findFirstOrThrow({
        where: { therapistId, patientId, revokedAt: null },
        include: {
          patient: { select: { id: true, name: true, email: true, avatar: { select: { updatedAt: true } } } },
        },
      });
      const today = todayInAppZone();
      const agenda = access.sharedAreas.includes('APPOINTMENTS');
      const { last, next, status, pause } = agenda
        ? await appointments.list(patientId)
        : { last: null, next: null, status: null, pause: null };
      return {
        patient: {
          id: link.patient.id,
          name: link.patient.name,
          email: link.patient.email,
          linkedAt: link.createdAt.toISOString(),
          // Foto (DEC-061): a imagem vem de /therapist/patients/:id/avatar.
          avatarVersion: avatarVersion(link.patient.avatar),
        },
        today,
        lastAppointment: withoutReason(last),
        nextAppointment: withoutReason(next),
        // Situação da agenda (DEC-045): o selo "em pausa" ou "encerrada" na tela da terapeuta.
        // Só a situação e as datas da pausa; os motivos ficam na rota da agenda, com o aceite.
        agendaStatus: status,
        pause,
        highlight: highlightWindow(next?.date ?? null, today),
        // O tipo do vínculo e o que o paciente liberou para esta profissional (DEC-097).
        access: { kind: access.kind, sharedAreas: access.sharedAreas },
      };
    },

    // As fotos só com a caixa delas liberada, e o prazo só com a agenda (DEC-103). As que o paciente
    // pediu para ler trazem o status de leitura desta profissional; as outras, null (DEC-147).
    async listActivities(therapistId: string, patientId: string, query: ListActivitiesQuery, sharedAreas: SharedArea[]) {
      const list = (await activities.list(patientId, query)).map((a) => activityForProfessional(a, sharedAreas));
      return readMarks.withActivityReadStatus(therapistId, list);
    },

    cycle(patientId: string, query: CycleQuery) {
      return appointments.cycle(patientId, query);
    },

    listAppointments(patientId: string, query: ListAppointmentsQuery) {
      return appointments.list(patientId, query);
    },

    // Pensamentos, Tensão e Ação saem com o status de leitura desta terapeuta (DEC-057).
    // Sem a agenda liberada, sai o prazo da explicação alternativa, que mostraria a próxima consulta.
    async listThoughtRecords(
      therapistId: string,
      patientId: string,
      query: ListThoughtRecordsQuery,
      sharedAreas: SharedArea[],
    ) {
      const records = (await thoughtRecords.list(patientId, query)).map((r) => thoughtForProfessional(r, sharedAreas));
      return readMarks.withReadStatus(therapistId, 'THOUGHT_RECORD', records);
    },

    async listTensionEpisodes(therapistId: string, patientId: string, query: ListTensionEpisodesQuery) {
      return readMarks.withReadStatus(therapistId, 'TENSION_EPISODE', await tensionEpisodes.list(patientId, query));
    },

    // Sem as fotos liberadas, a lista não diz quantas há; sem a agenda, sai o prazo delas.
    async listActions(therapistId: string, patientId: string, query: ListActionsQuery, sharedAreas: SharedArea[]) {
      const list = (await actions.list(patientId, query)).map((a) => actionForProfessional(a, sharedAreas));
      return readMarks.withReadStatus(therapistId, 'ACTION', list);
    },

    // "Sobre mim" (DEC-081), com o status de leitura da terapeuta; null quando o paciente não contou nada.
    async getAboutMe(therapistId: string, patientId: string) {
      const current = await aboutMe.get(patientId);
      if (!current) return null;
      const [withStatus] = await readMarks.withReadStatus(therapistId, 'ABOUT_ME', [current]);
      return withStatus ?? null;
    },

    // Meus Planos (DEC-094): os planos do paciente, sem status de leitura (só os registros entram
    // no "Para ler"), e os registros de um plano, com o status desta terapeuta. Plano de outra
    // pessoa é 403, pelo mesmo findOwnedPlan do paciente.
    listPlans(patientId: string) {
      return plans.list(patientId);
    },

    // A rota valida profissional, vínculo, área e aceites; o plano continua pertencendo ao paciente.
    createPlan(patientId: string, input: CreatePlanInput) {
      return plans.create(patientId, input);
    },

    async listPlanEntries(therapistId: string, patientId: string, planId: string, query: ListPlanEntriesQuery) {
      return readMarks.withReadStatus(therapistId, 'PLAN_ENTRY', await plans.listEntries(patientId, planId, query));
    },

    // A visão "Não lidos" (DEC-057), fora do ciclo, só nas áreas liberadas (DEC-097), paginada (DEC-123).
    unread(
      therapistId: string,
      patientId: string,
      privacyVersion: string | null,
      sharedAreas: SharedArea[],
      query?: UnreadQuery,
    ) {
      return readMarks.unread(therapistId, patientId, privacyVersion, sharedAreas, query);
    },
  };
}

export type TherapistService = ReturnType<typeof createTherapistService>;
