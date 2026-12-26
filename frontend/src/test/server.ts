import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { Activity } from '../features/activities/activities-api';
import type { AgendaResponse, Session } from '../features/appointments/appointments-api';
import type { SessionUser } from '../features/auth/auth-api';
import { DEFAULT_ACCESSIBILITY } from '../features/profile/accessibility';
import type { TensionEpisode } from '../features/tension-episodes/tension-episodes-api';
import type { ThoughtRecord } from '../features/thought-records/thought-records-api';
import type { RemindersResponse } from '../features/reminders/reminders-api';
import type { PeriodSummary } from '../features/summary/summary-api';

// Pessoa fictícia usada nos testes (regra 5 do AGENTS.md).
export const fakeUser: SessionUser = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Ana Fictícia',
  email: 'ana@faisca.test',
  profiles: { patient: true, therapist: false },
  privacyUpToDate: true,
  privacyAreas: { thoughtRecords: true, tensionEpisodes: true, appointmentSchedule: true, actions: true, actionPhotos: true, aboutMe: true, plans: true, activityPhotos: true, tasks: true, sleepMood: true, medication: true, community: true, medications: true, readReceipts: true, messages: true, teamSupport: true },
  pendingAnnouncement: null,
  palette: 'SALVIA',
  accessibility: DEFAULT_ACCESSIBILITY,
};

// Conta que só aceitou o aviso de antes do RPD: nenhuma área nova liberada.
export const outdatedPrivacy = {
  privacyUpToDate: false,
  privacyAreas: { thoughtRecords: false, tensionEpisodes: false, appointmentSchedule: false, actions: false, actionPhotos: false, aboutMe: false, plans: false, activityPhotos: false, tasks: false, sleepMood: false, medication: false, community: false, medications: false, readReceipts: false, messages: false, teamSupport: false },
} satisfies Partial<SessionUser>;

// Sessão fictícia da agenda (DEC-045): recorrente e agendada, às 14:00, por padrão.
export function fakeSession(date: string, overrides: Partial<Session> = {}): Session {
  return {
    kind: 'RECORRENTE',
    date,
    time: '14:00',
    status: 'AGENDADA',
    originalDate: date,
    rescheduled: false,
    reason: null,
    appointmentId: null,
    ...overrides,
  };
}

// Agenda fictícia: sem agenda e sem sessões, por padrão.
export function fakeAgenda(overrides: Partial<AgendaResponse> = {}): AgendaResponse {
  return {
    status: 'SEM_AGENDA',
    schedule: null,
    pause: null,
    from: '2026-06-25',
    to: '2026-12-24',
    sessions: [],
    upcoming: [],
    last: null,
    next: null,
    ...overrides,
  };
}

// Atividade fictícia com valores padrão; cada teste troca só o que importa.
let activitySeq = 0;
export function fakeActivity(overrides: Partial<Activity> = {}): Activity {
  activitySeq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(activitySeq).padStart(12, '0')}`,
    name: 'Caminhada fictícia',
    activityDate: '2026-09-24',
    status: 'PLANEJADA',
    wantBefore: null,
    pleasure: null,
    achievement: null,
    observation: null,
    // Sem fotos por padrão (DEC-103); aberta, então dá para adicionar.
    photos: [],
    photosDeadline: null,
    photosOpen: true,
    // Sem destaque para a profissional (DEC-147).
    readRequestedAt: null,
    createdAt: '2026-09-20T12:00:00.000Z',
    updatedAt: '2026-09-20T12:00:00.000Z',
    ...overrides,
  };
}

// Registro de Pensamentos fictício, do dia de hoje dos testes e ainda editável.
let thoughtSeq = 0;
export function fakeThoughtRecord(overrides: Partial<ThoughtRecord> = {}): ThoughtRecord {
  thoughtSeq += 1;
  return {
    id: `00000000-0000-4000-9000-${String(thoughtSeq).padStart(12, '0')}`,
    situationDate: '2026-09-24',
    situation: 'Situação fictícia',
    automaticThought: 'Pensamento fictício',
    beliefLevel: 7,
    emotions: [{ emotion: 'ANSIEDADE', intensity: 8, intensityAfter: null, otherLabel: null }],
    behavior: 'Comportamento fictício',
    consequence: 'Consequência fictícia',
    alternativeExplanation: null,
    alternativeAddedAt: null,
    editable: true,
    alternativeDeadline: null,
    canAddAlternative: false,
    createdAt: '2026-09-24T15:00:00.000Z',
    updatedAt: '2026-09-24T15:00:00.000Z',
    ...overrides,
  };
}

// Episódio de tensão fictício (DEC-042); cada teste troca só o que importa.
let tensionSeq = 0;
export function fakeTensionEpisode(overrides: Partial<TensionEpisode> = {}): TensionEpisode {
  tensionSeq += 1;
  return {
    id: `00000000-0000-4000-a000-${String(tensionSeq).padStart(12, '0')}`,
    episodeDate: '2026-09-24',
    episodeTime: '14:30',
    situation: 'Situação fictícia de tensão',
    tensionLevel: 8,
    vocalizeUrge: 6,
    behavior: 'Comportamento fictício',
    consequence: 'Consequência fictícia',
    editable: true,
    createdAt: '2026-09-24T18:00:00.000Z',
    updatedAt: '2026-09-24T18:00:00.000Z',
    ...overrides,
  };
}

// Resumo do período fictício (DEC-100): todas as áreas fechadas, por padrão; cada teste abre as que usa.
export function fakePeriodSummary(overrides: Partial<PeriodSummary> = {}): PeriodSummary {
  return {
    period: { from: '2026-08-13', to: '2026-11-12' },
    previousPeriod: { from: '2026-05-14', to: '2026-08-12' },
    daysWithRecords: { current: 0, previous: 0 },
    activities: null,
    thoughtRecords: null,
    tensionEpisodes: null,
    actions: null,
    plans: null,
    tasks: null,
    sleepMood: null,
    medication: null,
    medications: null,
    ...overrides,
  };
}

export function apiError(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

// Sessão logada: sobrescreve o padrão (sem sessão) no teste que precisar.
export const loggedIn = http.get('*/api/auth/me', () => HttpResponse.json({ user: fakeUser }));

// Respostas padrão da API simulada. Cada teste pode sobrescrever com server.use(...).
export const handlers = [
  http.get('*/api/session-priorities', () => HttpResponse.json({ records: [], history: [], nextChangeAt: null })),
  http.get('*/api/therapist/patients/:patientId/session-priorities', () => HttpResponse.json({ records: [], history: [], nextChangeAt: null })),
  http.get('*/api/profile', () =>
    HttpResponse.json({
      profile: {
        fullName: null,
        palette: 'SALVIA',
        avatarVersion: null,
        accessibility: DEFAULT_ACCESSIBILITY,
      },
    }),
  ),
  http.get('*/api/health', () =>
    HttpResponse.json({ status: 'ok', timestamp: '2026-01-01T12:00:00.000Z' }),
  ),
  http.get('*/api/auth/me', () => apiError(401, 'UNAUTHENTICATED', 'Entre na sua conta para continuar.')),
  // Semana vazia e nenhuma consulta, por padrão.
  http.get('*/api/activities', () => HttpResponse.json({ activities: [] })),
  http.get('*/api/thought-records', () => HttpResponse.json({ thoughtRecords: [] })),
  http.get('*/api/tension-episodes', () => HttpResponse.json({ tensionEpisodes: [] })),
  http.get('*/api/actions', () => HttpResponse.json({ actions: [] })),
  http.get('*/api/appointments', () => HttpResponse.json(fakeAgenda())),
  http.get('*/api/appointments/invitations', () => HttpResponse.json({ invitations: [] })),
  // Sem agenda, sem ciclo: as telas usam a semana (DEC-050).
  http.get('*/api/appointments/cycle', () => HttpResponse.json({ today: '2026-09-24', cycle: null })),
  // Sem vínculo e sem pacientes, por padrão.
  http.get('*/api/link', () => HttpResponse.json({ links: [], link: null, invite: null, code: null })),
  http.get('*/api/links/patients', () => HttpResponse.json({ patients: [] })),
  // "Lido" para o paciente (DEC-118): nenhuma leitura visível, por padrão.
  http.get('*/api/read-receipts', () => HttpResponse.json({ receipts: [] })),
  // Mural de avisos (DEC-080) e mural da equipe (DEC-155): nenhum aviso, por padrão.
  http.get('*/api/notices', () => HttpResponse.json({ notices: [], unseenCount: 0 })),
  http.get('*/api/therapist/notices', () => HttpResponse.json({ notices: [] })),
  http.get('*/api/therapist/team-notices', () => HttpResponse.json({ notices: [], unseenCount: 0 })),
  http.put('*/api/therapist/team-notices/seen', () => HttpResponse.json({ notices: [], unseenCount: 0 })),
  // Conversa com a equipe (DEC-156): sem conversa e sem resposta não lida, por padrão.
  http.get('*/api/therapist/team-conversation/unread', () => HttpResponse.json({ unread: false })),
  http.get('*/api/therapist/team-conversation', () =>
    HttpResponse.json({ conversationId: null, messages: [], next: null, unread: false, lastTopic: null }),
  ),
  http.put('*/api/therapist/team-conversation/seen', () => new HttpResponse(null, { status: 204 })),
  // Nada para ler, por padrão (DEC-058).
  http.get('*/api/therapist/patients/:patientId/unread', () =>
    HttpResponse.json({
      thoughtRecords: [],
      tensionEpisodes: [],
      actions: [],
      aboutMe: [],
      planEntries: [],
      counts: { thoughtRecords: 0, tensionEpisodes: 0, actions: 0, aboutMe: 0, planEntries: 0 },
    }),
  ),
  // Resumo do período sem nenhuma área, por padrão (DEC-100): o cartão da profissional fica escondido.
  http.get('*/api/period-summary', () => HttpResponse.json(fakePeriodSummary())),
  http.get('*/api/therapist/patients/:patientId/period-summary', () => HttpResponse.json(fakePeriodSummary())),
  http.get('*/api/tasks', () => HttpResponse.json({ tasks: [] })),
  // Sono e humor (DEC-107): nenhum dia registrado e a pergunta do remédio desligada, por padrão.
  http.get('*/api/daily-check-ins', () => HttpResponse.json({ checkIns: [], tracksMedication: false })),
  http.get('*/api/therapist/patients/:patientId/daily-check-ins', () => HttpResponse.json({ checkIns: [] })),
  // Remédios e o que sinto (DEC-115): nada anotado e a seção desligada, por padrão.
  http.get('*/api/medications', () => HttpResponse.json({ medications: [], symptoms: [], listsMedications: false })),
  http.get('*/api/therapist/patients/:patientId/medications', () => HttpResponse.json({ medications: [], symptoms: [] })),
  // Mensagens (DEC-127): sem mensagem nova e "visto" aceito, por padrão.
  http.get('*/api/messages/unread', () => HttpResponse.json({ unread: false })),
  // Dicas discretas (DEC-163): sem dica pendente por padrão para não interferir nos outros testes.
  http.get('*/api/tips', () =>
    HttpResponse.json({
      disabled: false,
      seenToday: true,
      seenTips: [],
      signals: { accountAgeDays: 0, patientRecordsCount: 0, hasAboutMe: false, has2fa: false },
    }),
  ),
  // Gaveta de frases (DEC-168): vazia, por padrão.
  http.get('*/api/phrases/favorites', () => HttpResponse.json({ phraseIds: [] })),
  http.put('*/api/messages/:linkId/seen', () => new HttpResponse(null, { status: 204 })),
  http.get('*/api/record-links', () => HttpResponse.json({ links: [] })),
  http.get('*/api/record-links/candidates', () => HttpResponse.json({ records: [] })),
  http.get('*/api/therapist/patients/:patientId/record-links', () => HttpResponse.json({ links: [] })),
  // Nenhum plano, por padrão (DEC-094, DEC-095): a aba Meus Planos fica escondida.
  http.get('*/api/plans', () => HttpResponse.json({ plans: [] })),
  http.get('*/api/therapist/patients/:patientId/plans', () => HttpResponse.json({ plans: [] })),
  // Verificação em duas etapas desligada, por padrão (DEC-092).
  http.get('*/api/auth/2fa', () =>
    HttpResponse.json({ available: true, emailEnabled: false, totpEnabled: false, recoveryCodesLeft: 0 }),
  ),
  // "Sobre mim" vazio, por padrão (DEC-081).
  http.get('*/api/about-me', () => HttpResponse.json({ aboutMe: null })),
  http.get('*/api/therapist/patients/:patientId/about-me', () => HttpResponse.json({ aboutMe: null })),
  // Lembretes desligados, por padrão (DEC-089, DEC-090).
  http.get('*/api/reminders', () =>
    HttpResponse.json({
      settings: {
        channel: 'EMAIL',
        morningEnabled: false,
        morningTime: '08:00',
        eveningEnabled: false,
        eveningTime: '20:00',
        appointmentEnabled: false,
        appointmentTiming: 'VESPERA',
        quietHoursEnabled: true,
        quietStart: '22:00',
        quietEnd: '07:00',
        pausedUntil: null,
        lastFallbackAt: null,
      },
      push: {
        configured: true,
        vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
        hasSubscription: false,
        subscriptionCount: 0,
      },
    } satisfies RemindersResponse),
  ),
];

export const server = setupServer(...handlers);
