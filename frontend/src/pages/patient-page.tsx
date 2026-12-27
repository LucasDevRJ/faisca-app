import { useQueryClient } from '@tanstack/react-query';
import { PatientReadReceipts } from '../features/read-receipts/read-receipts-request';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { Dialog } from '../components/ui/dialog';
import { buttonClasses } from '../components/ui/button-styles';
import type { Activity } from '../features/activities/activities-api';
import { ActionCard } from '../features/actions/action-card';
import { RECORD_ATTACHMENTS_ENABLED } from '../features/auth/privacy-version';
import { ACTION_VIDEOS_ENABLED, ACTIVITY_VIDEOS_ENABLED } from '../features/actions/action-video-api';
import { ActionChart } from '../features/actions/action-chart';
import { CycleGoal } from '../features/actions/cycle-goal';
import { ActivityCard } from '../features/activities/activity-card';
import { formatDayHeading, formatShortDay, startOfWeek, todayInAppZone } from '../features/activities/week';
import { AiSynthesisCard } from '../features/ai-synthesis/ai-synthesis-card';
import type { SourceRef, SynthesisArea } from '../features/ai-synthesis/ai-synthesis-api';
import { TherapistJourneyCard } from '../features/ai-journey/therapist-journey-card';
import type { JourneySourceRef } from '../features/ai-journey/ai-journey-api';
import { AI_JOURNEY_SHOWN, AI_SYNTHESIS_SHOWN } from '../features/auth/privacy-version';
import { TherapistCycleSummary } from '../features/cycle/cycle-summary';
import { PeriodNav } from '../features/cycle/period-nav';
import { CycleReportButton } from '../features/cycle-report/cycle-report-button';
import { usePeriod } from '../features/cycle/use-period';
import { WeekChart } from '../features/activities/week-chart';
import { statusBadge } from '../features/appointments/agenda-format';
import { sessionDays } from '../features/appointments/appointments-api';
import { AppointmentLine } from '../features/appointments/appointments-card';
import { PatientAgenda } from '../features/therapist/patient-agenda';
import { MonthsNav } from '../features/therapist/months-nav';
import { inPeriod, onPeriod, useMonthsPeriod, type PeriodScope } from '../features/therapist/months-period';
import type { SharedArea } from '../features/links/links-api';
import { useSession } from '../features/auth/use-session';
import { formatDate } from '../features/links/link-format';
import { PATIENTS_KEY, useLinkedPatients } from '../features/links/use-links';
import { daysInRange, type DateRange } from '../features/therapist/period';
import { MarkAllRead, ReadControl, ReadSelectionCheckbox } from '../features/therapist/read-control';
import { MAX_SELECTED_READ_ITEMS, readItemKey, ReadSelectionContext } from '../features/therapist/read-selection-context';
import { toReadLabel, unreadBreakdown, unreadTotal } from '../features/therapist/read-format';
import {
  isPending,
  type ReadItem,
  type ReadType,
  type UnreadResponse,
  type WithRead,
} from '../features/therapist/read-marks-api';
import type { PatientSummary } from '../features/therapist/therapist-api';
import {
  isForbidden,
  patientCycleQuery,
  usePatientAboutMe,
  usePatientActions,
  usePatientActivities,
  usePatientAppointments,
  usePatientPlans,
  usePatientSummary,
  usePatientTensionEpisodes,
  usePatientThoughtRecords,
  usePatientPeriodSummary,
  usePatientUnread,
} from '../features/therapist/use-therapist';
import { TensionChart } from '../features/tension-episodes/tension-chart';
import { TensionEpisodeCard } from '../features/tension-episodes/tension-episode-card';
import type { TensionEpisode } from '../features/tension-episodes/tension-episodes-api';
import { PrivacyConsentGate } from '../features/auth/privacy-consent';
import { ThoughtRecordCard } from '../features/thought-records/thought-record-card';
import type { ThoughtRecord } from '../features/thought-records/thought-records-api';
import { needsPrivacyConsent } from '../features/thought-records/use-thought-records';
import { AboutMeCard } from '../features/about-me/about-me-card';
import { PatientTasksTab } from '../features/tasks/patient-tasks-tab';
import { PatientSleepMoodTab } from '../features/daily-check-ins/patient-sleep-mood-tab';
import { TaskCard } from '../features/tasks/task-card';
import { PatientPlansTab } from '../features/plans/patient-plans-tab';
import { PatientPeriodSummaryCard } from '../features/summary/period-summary-card';
import type { PeriodSummary } from '../features/summary/summary-api';
import { AREA_TITLE, summaryLinkClass, type SummaryArea } from '../features/summary/summary-format';
import { PlanEntryCard } from '../features/plans/plan-entry-card';
import { Avatar } from '../features/profile/avatar';
import type { SessionPriorities } from '../features/session-priorities/session-priorities-api';
import { SessionPrioritiesPanel } from '../features/session-priorities/session-priorities';
import { useSessionPriorities } from '../features/session-priorities/use-session-priorities';
import { avatarUrls } from '../features/profile/profile-api';
import { EmptyState } from '../components/ui/empty-state';

// Aba na URL (?aba=pensamentos ou ?aba=tensao), junto com o período (DEC-040, DEC-043).
// Sem ?aba, Atividades. ?aba=para-ler é a visão dos registros para ler, fora do ciclo (DEC-058).
// ?aba=planos é o Meus Planos (DEC-095), com o plano escolhido em ?plano=.
const TABS = ['pensamentos', 'tensao', 'acao', 'planos', 'tarefas', 'sono-humor', 'para-ler'] as const;
type RecordTab = (typeof TABS)[number] | null;

function parseTab(value: string | null): RecordTab {
  return TABS.find((tab) => tab === value) ?? null;
}

type ToReadFilterOption = {
  type: ReadType;
  slug: string;
  label: string;
  countKey: keyof UnreadResponse['counts'];
};

// Filtro único por tipo na visão "Para ler" (URL: ?aba=para-ler&tipo=...).
const TO_READ_FILTERS: ToReadFilterOption[] = [
  { type: 'ACTIVITY', slug: 'atividades', label: 'Atividades', countKey: 'activities' },
  { type: 'THOUGHT_RECORD', slug: 'pensamentos', label: 'Pensamentos', countKey: 'thoughtRecords' },
  { type: 'TENSION_EPISODE', slug: 'tensao', label: 'Tensão', countKey: 'tensionEpisodes' },
  { type: 'ACTION', slug: 'acao', label: 'Ação', countKey: 'actions' },
  { type: 'PLAN_ENTRY', slug: 'planos', label: 'Meus Planos', countKey: 'planEntries' },
  { type: 'TASK', slug: 'tarefas', label: 'Tarefas', countKey: 'tasks' },
  { type: 'ABOUT_ME', slug: 'sobre-mim', label: 'Sobre mim', countKey: 'aboutMe' },
];

function parseUnreadType(value: string | null): ReadType | null {
  return TO_READ_FILTERS.find((item) => item.slug === value)?.type ?? null;
}
const backLinkClass = 'self-start font-medium text-primary-text underline underline-offset-4';

// Registros de um paciente vinculado (SPEC, "Visão da terapeuta"; DEC-033). Só leitura: a única
// escrita é a marca de leitura da própria terapeuta (DEC-057, DEC-058), que não toca no registro.
export function PatientPage() {
  const { patientId = '' } = useParams();
  const summary = usePatientSummary(patientId);

  if (summary.isPending) {
    return (
      <p className="text-muted" aria-busy="true">
        Carregando…
      </p>
    );
  }

  if (summary.isError) {
    if (isForbidden(summary.error)) return <NoAccess />;
    return (
      <>
        <Link to="/pacientes" className={backLinkClass}>
          ‹ Meus pacientes
        </Link>
        <Alert tone="attention">
          <div className="flex flex-col gap-3">
            <p>Não conseguimos carregar os registros. Confira sua conexão e tente de novo.</p>
            <div>
              <Button variant="secondary" onClick={() => summary.refetch()}>
                Tentar de novo
              </Button>
            </div>
          </div>
        </Alert>
      </>
    );
  }

  return <PatientRecords patientId={patientId} summary={summary.data} />;
}

// Vínculo desfeito (ou que nunca existiu): mesma mensagem para todos os casos, como a API.
function NoAccess() {
  const queryClient = useQueryClient();

  // A lista de pacientes pode estar em memória com a pessoa ainda nela.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: PATIENTS_KEY });
  }, [queryClient]);

  return (
    <>
      <h1 className="text-3xl font-bold sm:text-4xl">Registros indisponíveis</h1>
      <Alert tone="attention">
        Você não tem mais acesso a estes registros. Isso acontece quando o paciente encerra o compartilhamento, e está
        tudo bem: se ele quiser, pode gerar um novo código.
      </Alert>
      <Link to="/pacientes" className={buttonClasses('secondary', 'self-start')}>
        Voltar para Meus pacientes
      </Link>
    </>
  );
}

function PatientRecords({ patientId, summary }: { patientId: string; summary: PatientSummary }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: user } = useSession();
  const { patient, today, lastAppointment, nextAppointment, agendaStatus, pause, access } = summary;
  // O que o paciente liberou para esta profissional (DEC-097): só essas abas aparecem (DEC-099).
  const shared = new Set<SharedArea>(access.sharedAreas);
  // A psiquiatra vê por meses (1, 2 ou 3); a psicóloga, pelo ciclo da consulta ou pela semana.
  const byMonths = access.kind === 'PSIQUIATRIA';
  const [agendaOpen, setAgendaOpen] = useState(false);
  const consented = Boolean(user?.privacyAreas.thoughtRecords);
  const tensionConsented = Boolean(user?.privacyAreas.tensionEpisodes);
  const actionsConsented = Boolean(user?.privacyAreas.actions);
  const aboutConsented = Boolean(user?.privacyAreas.aboutMe);
  const plansConsented = Boolean(user?.privacyAreas.plans);
  const tasksConsented = Boolean(user?.privacyAreas.tasks);
  // As atividades destacadas (DEC-147) não pedem aceite de área: bastam as Atividades liberadas.
  const anyReadConsented =
    consented || tensionConsented || actionsConsented || aboutConsented || plansConsented || tasksConsented ||
    shared.has('ACTIVITIES');
  const requestedTab = parseTab(searchParams.get('aba'));
  // As abas que o paciente liberou. Uma aba fechada pedida na URL abre a primeira liberada.
  // A aba Sono e humor aparece com qualquer uma das três caixas (DEC-107, DEC-115): a API tira o resto.
  const showCheckIns = shared.has('SLEEP_MOOD') || shared.has('MEDICATION');
  const showMedications = shared.has('MEDICATIONS');
  const allowedTabs = TAB_LABELS.map((item) => item.tab).filter((item) =>
    item === 'sono-humor' ? showCheckIns || showMedications : shared.has(TAB_AREA[item ?? 'atividades']),
  );
  const noAreas = allowedTabs.length === 0;
  // Sem aceite em nenhuma das três áreas, não há o que ler: um link salvo para "Para ler" abre o ciclo.
  const tab: RecordTab =
    requestedTab === 'para-ler'
      ? anyReadConsented
        ? 'para-ler'
        : (allowedTabs[0] ?? null)
      : allowedTabs.includes(requestedTab)
        ? requestedTab
        : (allowedTabs[0] ?? null);

  // Ciclo da consulta por padrão, ou a semana (DEC-050); sem a agenda liberada, a semana. A
  // psiquiatra vê por meses (DEC-099). O mesmo período vale para todas as abas.
  const { period, currentMonday, showCycle, showWeek } = usePeriod(
    patientCycleQuery(patientId, shared.has('APPOINTMENTS') && !byMonths),
    today,
  );
  const months = useMonthsPeriod(today);
  const range: DateRange = byMonths ? months.range : (period ?? { from: today, to: today });
  const scope: PeriodScope = byMonths ? 'months' : period?.mode === 'cycle' ? 'cycle' : 'week';
  const ready = byMonths || period !== null;

  // Só a aba aberta pergunta à API. O RPD e os episódios também esperam o aceite da versão do
  // aviso que os cita (DEC-039, DEC-042).
  const activities = usePatientActivities(patientId, tab || !ready || !shared.has('ACTIVITIES') ? null : range);
  const thoughts = usePatientThoughtRecords(patientId, ready && tab === 'pensamentos' && consented ? range : null);
  const tension = usePatientTensionEpisodes(patientId, ready && tab === 'tensao' && tensionConsented ? range : null);
  const actions = usePatientActions(patientId, ready && tab === 'acao' && actionsConsented ? range : null);
  // Os planos decidem se a aba aparece. Psicóloga com a área liberada pode iniciar mesmo sem planos
  // (DEC-102); sem o aceite da profissional, a aba aparece para ela aceitar (DEC-095).
  const plans = usePatientPlans(patientId, plansConsented && shared.has('PLANS'));
  const canCreatePlans = access.kind === 'PSICOLOGIA' && shared.has('PLANS');
  const showPlans =
    shared.has('PLANS') &&
    (tab === 'planos' || !plansConsented || (plans.data?.length ?? 0) > 0 || canCreatePlans);
  // Selo "consulta" nos dias com sessão. A agenda pede o aceite da versão que a cita (DEC-045);
  // sem ele, só a última e a próxima, que vêm no resumo.
  const agendaShared = shared.has('APPOINTMENTS');
  const agendaConsented = Boolean(user?.privacyAreas.appointmentSchedule);
  const agenda = usePatientAppointments(patientId, agendaConsented && agendaShared, range);
  // Os registros para ler (DEC-058), fora do ciclo: sempre que alguma das áreas tem aceite.
  const unreadFilter = tab === 'para-ler' ? parseUnreadType(searchParams.get('tipo')) : null;
  const unread = usePatientUnread(patientId, anyReadConsented, unreadFilter ?? undefined);
  const canReadPriorities = access.kind === 'PSICOLOGIA' && anyReadConsented;
  const priorityQuery = useSessionPriorities({ patientId, enabled: canReadPriorities, watch: canReadPriorities });
  const priorities = canReadPriorities && priorityQuery.isSuccess ? priorityQuery.data : undefined;
  const hasPriorities = Boolean(priorities?.records.length || priorities?.history.length);
  const archiveSessionDate = !period?.isCurrent ? period?.cycle?.session?.date : undefined;
  // Resumo do período em números (DEC-100), no topo: segue o período da tela.
  const periodSummary = usePatientPeriodSummary(patientId, ready && !noAreas && tab !== 'para-ler' ? range : null);
  const appointmentList = !agendaShared
    ? []
    : agendaConsented
      ? sessionDays(agenda.data)
      : [lastAppointment?.date, nextAppointment?.date].filter((d): d is string => Boolean(d));
  const appointmentDays = new Set(appointmentList);
  const badge = agendaStatus ? statusBadge(agendaStatus, pause, today) : null;
  // Síntese com IA (DEC-152, DEC-157): só com 'ON' na lista de pacientes, que já confere o
  // consentimento do paciente e os aceites das duas. Sem isso, nem pergunta à API.
  const linkedPatients = useLinkedPatients();
  const linkedPatientRow = linkedPatients.data?.find((item) => item.id === patient.id);
  const aiSynthesisOn =
    AI_SYNTHESIS_SHOWN &&
    access.kind === 'PSICOLOGIA' &&
    linkedPatientRow?.aiSynthesis === 'ON';
  const aiJourneySharedOn =
    AI_JOURNEY_SHOWN &&
    access.kind === 'PSICOLOGIA' &&
    linkedPatientRow?.aiJourneyShared === 'ON';

  // Vínculo desfeito enquanto a tela estava aberta.
  if (activities.isError && isForbidden(activities.error)) return <NoAccess />;
  if (thoughts.isError && isForbidden(thoughts.error) && !needsPrivacyConsent(thoughts.error)) return <NoAccess />;
  if (tension.isError && isForbidden(tension.error) && !needsPrivacyConsent(tension.error)) return <NoAccess />;
  if (actions.isError && isForbidden(actions.error) && !needsPrivacyConsent(actions.error)) return <NoAccess />;
  if (plans.isError && isForbidden(plans.error) && !needsPrivacyConsent(plans.error)) return <NoAccess />;
  if (unread.isError && isForbidden(unread.error) && !needsPrivacyConsent(unread.error)) return <NoAccess />;
  if (periodSummary.isError && isForbidden(periodSummary.error)) return <NoAccess />;

  const firstName = patient.name.split(' ')[0];

  function selectTab(target: RecordTab) {
    const next = new URLSearchParams(searchParams);
    if (target) next.set('aba', target);
    else next.delete('aba');
    if (target !== 'planos') {
      next.delete('plano');
      next.delete('planos');
    }
    if (target !== 'para-ler') {
      next.delete('tipo');
    }
    setSearchParams(next);
  }

  function selectUnreadFilter(type: ReadType | null) {
    const next = new URLSearchParams(searchParams);
    if (type) {
      const slug = TO_READ_FILTERS.find((item) => item.type === type)?.slug;
      if (slug) next.set('tipo', slug);
    } else {
      next.delete('tipo');
    }
    setSearchParams(next, { replace: true });
  }

  // Fonte da síntese: abre a aba da área na semana do registro e leva a tela até os registros.
  function openSynthesisSource(source: SourceRef) {
    const next = new URLSearchParams(searchParams);
    const target = SYNTHESIS_TAB[source.area];
    if (target) next.set('aba', target);
    else next.delete('aba');
    next.delete('plano');
    next.delete('ciclo');
    next.set('semana', startOfWeek(source.date));
    setSearchParams(next);
    requestAnimationFrame(() => document.getElementById('period-title')?.scrollIntoView?.({ block: 'start' }));
  }

  function openJourneySource(source: JourneySourceRef) {
    if (source.area === 'ABOUT_ME') {
      document.getElementById('patient-about-title')?.scrollIntoView?.({ block: 'start' });
      return;
    }
    if (source.date) {
      openSynthesisSource({ area: source.area, id: source.id, date: source.date });
    } else {
      selectTab(SYNTHESIS_TAB[source.area]);
    }
  }

  // "Criados neste ciclo" fica na URL, para valer ao trocar de ciclo e ao recarregar.
  function filterPlans(onlyCreatedInPeriod: boolean) {
    const next = new URLSearchParams(searchParams);
    if (onlyCreatedInPeriod) next.set('planos', 'periodo');
    else next.delete('planos');
    setSearchParams(next);
  }

  function selectPlan(planId: string) {
    const next = new URLSearchParams(searchParams);
    next.set('plano', planId);
    setSearchParams(next);
  }

  return (
    <>
      <Link to="/pacientes" className={backLinkClass}>
        ‹ Meus pacientes
      </Link>

      <section className="flex items-center gap-4">
        <Avatar
          name={patient.name}
          src={patient.avatarVersion ? avatarUrls.patient(patient.id, patient.avatarVersion) : null}
          size="lg"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-3xl font-bold break-words sm:text-4xl">{patient.name}</h1>
          <p className="break-all text-muted">{patient.email}</p>
          <p className="text-sm text-muted">Vinculado desde {formatDate(patient.linkedAt)}</p>
        </div>
      </section>
      {/* O pedido para ver quando ela lê, ou a opção para mudar de ideia (DEC-118). */}
      <PatientReadReceipts patientId={patientId} />
      {shared.size > 0 && (
        <Link to={`/pacientes/${patientId}/buscar`} className={buttonClasses('secondary', 'self-start')}>
          Buscar nos registros
        </Link>
      )}

      {shared.has('ABOUT_ME') && (
        <PatientAboutMe patientId={patientId} firstName={firstName ?? patient.name} consented={aboutConsented} />
      )}

      {agendaShared && (
        <section
          aria-labelledby="appointments-title"
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="appointments-title" className="text-lg font-semibold">
              Consultas
            </h2>
            {badge && <span className="rounded-full border border-border px-2 py-0.5 text-sm text-muted">{badge}</span>}
          </div>
          {lastAppointment || nextAppointment ? (
            <dl className="grid gap-3 sm:grid-cols-2">
              {nextAppointment && <AppointmentLine label="Próxima" session={nextAppointment} today={today} />}
              {lastAppointment && <AppointmentLine label="Última" session={lastAppointment} today={today} />}
            </dl>
          ) : (
            <p className="text-muted">{firstName} ainda não cadastrou consultas.</p>
          )}
          <Button
            variant="ghost"
            className="self-start px-0 underline"
            aria-expanded={agendaOpen}
            onClick={() => setAgendaOpen((open) => !open)}
          >
            {agendaOpen ? 'Esconder a agenda' : 'Ver a agenda'}
          </Button>
          {agendaOpen && <PatientAgenda patientId={patientId} consented={agendaConsented} today={today} />}
        </section>
      )}

      {noAreas && tab !== 'para-ler' && (
        <EmptyState>
          {firstName} ainda não liberou nenhuma área para você. Quando liberar, os registros aparecem aqui.
        </EmptyState>
      )}

      {RECORD_ATTACHMENTS_ENABLED && !user?.privacyAreas.recordAttachments && (
        ((tab === 'pensamentos' || tab === 'para-ler') && consented && shared.has('THOUGHT_RECORDS') && shared.has('THOUGHT_ATTACHMENTS')) ||
        ((tab === 'tensao' || tab === 'para-ler') && tensionConsented && shared.has('TENSION_EPISODES') && shared.has('TENSION_ATTACHMENTS'))
      ) && <PrivacyConsentGate area="recordAttachments" audience="therapist" />}
      {tab === 'para-ler' ? (
        <ToReadView
          key={patientId}
          patientId={patientId}
          firstName={firstName ?? patient.name}
          query={unread}
          priorities={priorities}
          filterType={unreadFilter}
          onFilterChange={selectUnreadFilter}
          onBack={() => selectTab(null)}
        />
      ) : (
        <>
          {(hasPriorities || (unread.data && unreadTotal(unread.data.counts) > 0)) && (
            <ToReadCard counts={unread.data?.counts} hasPriorities={hasPriorities} onOpen={() => selectTab('para-ler')} />
          )}

          {aiSynthesisOn && <AiSynthesisCard patientId={patientId} onOpenSource={openSynthesisSource} />}

          {aiJourneySharedOn && (
            <TherapistJourneyCard
              patientId={patientId}
              firstName={firstName ?? patient.name}
              onOpenSource={openJourneySource}
            />
          )}

          {!noAreas && (
            <PatientPeriodSummaryCard
              query={periodSummary}
              link={(area) => (
                <button type="button" className={summaryLinkClass} onClick={() => selectTab(SUMMARY_TAB[area])}>
                  Ver registros<span className="sr-only"> de {AREA_TITLE[area]}</span>
                </button>
              )}
            />
          )}

          {!noAreas && (
            <RecordTabs
              tab={tab}
              onSelect={selectTab}
              summary={periodSummary.data}
              showPlans={showPlans}
              allowed={allowedTabs}
            />
          )}

          {!noAreas && (
            <section aria-labelledby="period-title" className="flex flex-col gap-5 sm:gap-6">
              {byMonths ? (
                <MonthsNav
                  months={months.months}
                  range={months.range}
                  isCurrent={months.isCurrent}
                  onMonths={months.setMonths}
                  onPrevious={months.previous}
                  onNext={months.next}
                />
              ) : period ? (
                <PeriodNav
                  period={period}
                  today={today}
                  audience="therapist"
                  currentMonday={currentMonday}
                  onCycle={showCycle}
                  onWeek={showWeek}
                  actions={shared.has('APPOINTMENTS') && period.isCurrent && (period.mode === 'cycle' || !period.hasCycle) ? <CycleReportButton key={patientId} patientId={patientId} /> : undefined}
                  summary={<TherapistCycleSummary patientId={patientId} range={period} />}
                />
              ) : (
                <p className="text-muted" aria-busy="true">
                  Carregando…
                </p>
              )}

              {priorities && archiveSessionDate && <SessionPrioritiesPanel data={priorities} patientId={patientId} sessionDate={archiveSessionDate} />}

              {tab === 'sono-humor' ? (
                <PatientSleepMoodTab
                  patientId={patientId}
                  firstName={firstName ?? patient.name}
                  consented={Boolean(user?.privacyAreas.sleepMood)}
                  medicationsConsented={Boolean(user?.privacyAreas.medications)}
                  showCheckIns={showCheckIns}
                  showMedications={showMedications}
                  range={range}
                  ready={ready}
                />
              ) : tab === 'tarefas' ? <PatientTasksTab patientId={patientId} consented={tasksConsented} /> : tab === 'planos' ? (
                <PatientPlansTab
                  patientId={patientId}
                  firstName={firstName ?? patient.name}
                  consented={plansConsented && !(plans.isError && needsPrivacyConsent(plans.error))}
                  plans={plans}
                  selectedId={searchParams.get('plano')}
                  onSelect={selectPlan}
                  range={range}
                  ready={ready}
                  scope={scope}
                  today={today}
                  canCreate={canCreatePlans && plansConsented}
                  onlyCreatedInPeriod={searchParams.get('planos') === 'periodo'}
                  onFilterChange={filterPlans}
                />
              ) : tab === 'acao' ? (
                <>
                  {ACTION_VIDEOS_ENABLED && shared.has('ACTION_VIDEOS') && shared.has('ACTIONS') &&
                    actionsConsented && !user?.privacyAreas.actionVideos && (
                      <PrivacyConsentGate area="actionVideos" audience="therapist" />
                    )}
                  <ActionsTab
                    patientId={patientId}
                    consented={actionsConsented && !(actions.isError && needsPrivacyConsent(actions.error))}
                    query={actions}
                    range={range}
                    scope={scope}
                    today={today}
                  />
                </>
              ) : tab === 'tensao' ? (
                <TensionTab
                  patientId={patientId}
                  consented={tensionConsented && !(tension.isError && needsPrivacyConsent(tension.error))}
                  query={tension}
                  range={range}
                  scope={scope}
                  today={today}
                  appointmentDays={appointmentList}
                />
              ) : tab === 'pensamentos' ? (
                <ThoughtsTab
                  patientId={patientId}
                  consented={consented && !(thoughts.isError && needsPrivacyConsent(thoughts.error))}
                  query={thoughts}
                  range={range}
                  scope={scope}
                  today={today}
                />
              ) : (
                <>
                  {ACTIVITY_VIDEOS_ENABLED && shared.has('ACTIVITIES') && shared.has('ACTIVITY_VIDEOS') &&
                    !user?.privacyAreas.activityVideos && (
                      <PrivacyConsentGate area="activityVideos" audience="therapist" />
                    )}
                  {activities.isPending && (
                    <p className="text-muted" aria-busy="true">
                      Carregando os registros…
                    </p>
                  )}

                  {activities.isError && (
                    <Alert tone="attention">
                      <div className="flex flex-col gap-3">
                        <p>Não conseguimos carregar este período. Confira sua conexão e tente de novo.</p>
                        <div>
                          <Button variant="secondary" onClick={() => activities.refetch()}>
                            Tentar de novo
                          </Button>
                        </div>
                      </div>
                    </Alert>
                  )}

                  {activities.isSuccess && (
                    <>
                      {activities.data.length === 0 && (
                        <EmptyState>
                          Nada registrado {inPeriod(scope)}.
                        </EmptyState>
                      )}

                      <WeekChart activities={activities.data} period={onPeriod(scope)} />

                      {/* As destacadas pelo paciente (DEC-147) têm o "Lido"; o "Marcar todos" marca só elas. */}
                      <MarkAllRead
                        patientId={patientId}
                        items={pendingItems(
                          'ACTIVITY',
                          activities.data.flatMap((a) =>
                            a.readRequestedAt && a.readStatus ? [{ id: a.id, readStatus: a.readStatus, readAt: a.readAt ?? null }] : [],
                          ),
                        )}
                      />

                      <DayList
                        patientId={patientId}
                        firstName={firstName ?? patient.name}
                        showVideo={shared.has('ACTIVITY_VIDEOS') && user?.privacyAreas.activityVideos === true}
                        days={
                          byMonths
                            ? daysInRange(range).filter((day) => activities.data.some((a) => a.activityDate === day))
                            : daysInRange(range)
                        }
                        activities={activities.data}
                        today={today}
                        appointmentDays={appointmentDays}
                      />
                    </>
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}

type DayListProps = {
  patientId: string;
  firstName: string;
  showVideo: boolean;
  days: string[];
  activities: Activity[];
  today: string;
  appointmentDays: Set<string>;
};

function DayList({ patientId, firstName, showVideo, days, activities, today, appointmentDays }: DayListProps) {
  return (
    <ol className="cascade-list flex flex-col gap-2 sm:gap-6">
      {days.map((day) => {
        const ofDay = activities.filter((a) => a.activityDate === day);
        return (
          <li key={day} className="flex flex-col gap-2 sm:gap-3">
            <h3 className={`font-semibold first-letter:uppercase sm:text-lg ${ofDay.length ? '' : 'text-muted'}`}>
              {formatDayHeading(day)}
              {day === today && (
                <span className="ml-2 rounded-sm bg-primary px-2 py-0.5 text-sm font-medium text-on-primary">hoje</span>
              )}
              {appointmentDays.has(day) && (
                <span className="ml-2 rounded-sm border border-primary px-2 py-0.5 text-sm font-medium text-primary-text">
                  consulta
                </span>
              )}
            </h3>
            {ofDay.length > 0 && (
              <div className="flex flex-col gap-3">
                {ofDay.map((activity) => (
                  <ActivityCard
                    key={activity.id}
                    activity={activity}
                    readOnly
                    patientId={patientId}
                    showVideo={showVideo}
                    patientFirstName={firstName}
                  />
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// Nomes curtos, iguais às abas do paciente: "Registro de Pensamentos" não cabe num celular (DEC-043).
// Com quatro, grade 2×2 no celular (DEC-052); com o Meus Planos, 3 colunas (DEC-095).
// O "Ver registros" de cada bloco do resumo abre a aba da área.
const SUMMARY_TAB: Record<SummaryArea, RecordTab> = {
  activities: null,
  thoughtRecords: 'pensamentos',
  tensionEpisodes: 'tensao',
  actions: 'acao',
  plans: 'planos',
  sleepMood: 'sono-humor',
  medication: 'sono-humor',
  medications: 'sono-humor',
};

// A aba de cada área das fontes da síntese com IA (DEC-152).
const SYNTHESIS_TAB: Record<SynthesisArea, RecordTab> = {
  THOUGHT_RECORDS: 'pensamentos',
  TENSION_EPISODES: 'tensao',
  ACTIONS: 'acao',
  ACTIVITIES: null,
  PLANS: 'planos',
  TASKS: 'tarefas',
  SLEEP_MOOD: 'sono-humor',
};

const TAB_LABELS: { tab: RecordTab; label: string }[] = [
  { tab: null, label: 'Atividades' },
  { tab: 'pensamentos', label: 'Pensamentos' },
  { tab: 'tensao', label: 'Tensão' },
  { tab: 'acao', label: 'Ação' },
  { tab: 'planos', label: 'Meus Planos' },
  { tab: 'tarefas', label: 'Tarefas' },
  { tab: 'sono-humor', label: 'Sono e humor' },
];

// A área de cada aba, para mostrar só as liberadas (DEC-097, DEC-099).
const TAB_AREA: Record<NonNullable<RecordTab> | 'atividades', SharedArea> = {
  atividades: 'ACTIVITIES',
  pensamentos: 'THOUGHT_RECORDS',
  tensao: 'TENSION_EPISODES',
  acao: 'ACTIONS',
  planos: 'PLANS',
  tarefas: 'TASKS',
  'sono-humor': 'SLEEP_MOOD',
  'para-ler': 'ACTIVITIES',
};

// Total de registros de cada aba no período selecionado (DEC-184): o card "Para ler" acima já
// mostra o total pendente de qualquer data; aqui cada aba reflete o ciclo/semana/meses aberto.
function tabPeriodCount(tab: RecordTab, summary: PeriodSummary | undefined): number | null {
  if (!summary) return null;
  switch (tab) {
    case null:
      return summary.activities
        ? summary.activities.current.done + summary.activities.current.notDone + summary.activities.current.open
        : null;
    case 'pensamentos':
      return summary.thoughtRecords ? summary.thoughtRecords.current.count : null;
    case 'tensao':
      return summary.tensionEpisodes ? summary.tensionEpisodes.current.count : null;
    case 'acao':
      return summary.actions
        ? summary.actions.current.evaluated + summary.actions.current.notDone + summary.actions.current.planned
        : null;
    case 'planos':
      return summary.plans ? summary.plans.current.entries : null;
    case 'tarefas':
      return summary.tasks ? summary.tasks.current.count : null;
    case 'sono-humor': {
      const checkInDays = Math.max(summary.sleepMood?.current.series.length ?? 0, summary.medication?.current.days ?? 0);
      if (summary.sleepMood || summary.medication) return checkInDays;
      if (summary.medications) {
        return summary.medications.current.changes.length + summary.medications.current.newSymptoms;
      }
      return null;
    }
    default:
      return null;
  }
}

type RecordTabsProps = {
  tab: RecordTab;
  onSelect: (tab: RecordTab) => void;
  summary: PeriodSummary | undefined;
  showPlans: boolean;
  // As abas que o paciente liberou para esta profissional (DEC-099).
  allowed: RecordTab[];
};

function RecordTabs({ tab, onSelect, summary, showPlans, allowed }: RecordTabsProps) {
  const labels = TAB_LABELS.filter((item) => allowed.includes(item.tab) && (item.tab !== 'planos' || showPlans));
  return (
    <div
      role="group"
      aria-label="Tipo de registro"
      // sm:flex-wrap: com 5 a 7 abas, a linha não cabe e as abas passam para a de baixo, como nas
      // abas do paciente (patient-tabs-layout). Sem isso, cada botão encolhia até quebrar a palavra
      // no meio ("Pensame/ntos"); sm:whitespace-nowrap no nome garante a palavra inteira.
      className={`grid min-w-0 ${labels.length > 4 ? 'grid-cols-3' : 'grid-cols-2'} gap-2 sm:flex sm:flex-wrap`}
    >
      {labels.map((item) => {
        const count = tabPeriodCount(item.tab, summary);
        return (
          <Button
            key={item.label}
            variant={tab === item.tab ? 'primary' : 'secondary'}
            aria-pressed={tab === item.tab}
            // px-1! e sm:px-5!: o Button já traz px-5, e sem o "!" o espaço menor perdia no celular. Com 20 px
            // de cada lado, sobravam 69 px para o texto e "Pensamentos" quebrava no meio. Em tela muito
            // estreita (abaixo de 360 px), a letra diminui um pouco para a palavra caber inteira.
            className={`min-w-0 px-1! text-sm leading-tight max-[359px]:text-xs sm:px-5! sm:text-base ${
              labels.length > 4 ? 'flex-col gap-y-0.5 sm:flex-row sm:gap-y-0' : ''
            }`}
            onClick={() => onSelect(item.tab)}
          >
            <span className="min-w-0 max-w-full break-words text-center sm:whitespace-nowrap">{item.label}</span>
            {count ? (
              <>
                <span
                  aria-hidden="true"
                  className="shrink-0 rounded-full bg-bg px-1.5 text-xs font-semibold text-text tabular-nums"
                >
                  {count}
                </span>
                <span className="sr-only">
                  , {count} {count === 1 ? 'registro' : 'registros'} no período
                </span>
              </>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}

// Card acima das abas (DEC-058): só aparece quando há algo para ler.
function ToReadCard({ counts, hasPriorities, onOpen }: { counts?: UnreadResponse['counts']; hasPriorities: boolean; onOpen: () => void }) {
  const total = counts ? unreadTotal(counts) : 0;
  return (
    <section
      aria-labelledby="to-read-title"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="to-read-title" className="font-semibold">
          {total > 0 ? toReadLabel(total) : 'Pauta da sessão'}
        </h2>
        {counts && total > 0 && <p className="text-sm text-muted">{unreadBreakdown(counts)}</p>}
      </div>
      <Button variant="secondary" className="self-start sm:self-auto" onClick={onOpen}>
        {hasPriorities && total === 0 ? 'Ver Para ler e pautas' : 'Ver os registros para ler'}
      </Button>
    </section>
  );
}

type ToReadEntry = {
  key: string;
  area: string;
  date: string;
  createdAt: string;
  item: ReadItem;
  label: string;
  card: ReactNode;
};

// A visão "para ler" (DEC-058): as áreas liberadas fora do ciclo, do mais antigo ao mais novo, com
// filtro único por tipo (DEC-186).
function ToReadView({
  patientId,
  firstName,
  query,
  priorities,
  filterType,
  onFilterChange,
  onBack,
}: {
  patientId: string;
  firstName: string;
  query: ReturnType<typeof usePatientUnread>;
  priorities?: SessionPriorities;
  filterType: ReadType | null;
  onFilterChange: (type: ReadType | null) => void;
  onBack: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const focusFromIndexRef = useRef<number | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [lastCounts, setLastCounts] = useState<UnreadResponse['counts'] | undefined>(query.data?.counts);
  const [filterNotice, setFilterNotice] = useState<string | null>(null);
  if (query.data?.counts && query.data.counts !== lastCounts) {
    setLastCounts(query.data.counts);
  }
  const counts = query.data?.counts ?? lastCounts;
  const availableFilters = counts ? TO_READ_FILTERS.filter((opt) => (counts[opt.countKey] ?? 0) > 0) : [];
  const totalUnread = counts ? unreadTotal(counts) : 0;
  const activeFilter = filterType ? (TO_READ_FILTERS.find((opt) => opt.type === filterType) ?? null) : null;
  const activeCount = activeFilter && query.data?.counts ? (query.data.counts[activeFilter.countKey] ?? 0) : null;
  const { thoughtRecords, tensionEpisodes, actions, aboutMe, planEntries, tasks, activities } = query.data ?? {};
  const priorityKeys = new Set(priorities?.records.map(({ type, id }) => `${type}:${id}`));
  const entries: ToReadEntry[] = [
    // Atividades destacadas pelo paciente (DEC-147), pelo dia da atividade.
    ...(activities ?? []).map((activity) => ({
      key: `act-${activity.id}`,
      area: 'Atividade',
      date: activity.activityDate,
      createdAt: activity.createdAt,
      item: { type: 'ACTIVITY' as const, id: activity.id },
      label: activity.name,
      card: <ActivityCard activity={activity} readOnly patientId={patientId} patientFirstName={firstName} />,
    })),
    ...(tasks ?? []).map((task) => ({
      key: `task-${task.id}`, area: 'Tarefa', date: todayInAppZone(new Date(task.respondedAt ?? task.updatedAt)), createdAt: task.updatedAt,
      item: { type: 'TASK' as const, id: task.id },
      label: task.title ?? 'Tarefa',
      card: <TaskCard task={task} readOnly patientId={patientId} footer={<ReadControl patientId={patientId} type="TASK" record={task} label={task.title ?? 'Tarefa'} />} />,
    })),
    ...(thoughtRecords ?? []).map((record) => ({
      key: `t-${record.id}`,
      area: 'Pensamento',
      date: record.situationDate,
      createdAt: record.createdAt,
      item: { type: 'THOUGHT_RECORD' as const, id: record.id },
      label: record.situation,
      card: (
        <ThoughtRecordCard
          record={record}
          readOnly
          patientId={patientId}
          footer={<ReadControl patientId={patientId} type="THOUGHT_RECORD" record={record} label={record.situation} />}
        />
      ),
    })),
    ...(tensionEpisodes ?? []).map((episode) => ({
      key: `e-${episode.id}`,
      area: 'Tensão',
      date: episode.episodeDate,
      createdAt: episode.createdAt,
      item: { type: 'TENSION_EPISODE' as const, id: episode.id },
      label: episode.situation,
      card: (
        <TensionEpisodeCard
          episode={episode}
          readOnly
          patientId={patientId}
          footer={
            <ReadControl patientId={patientId} type="TENSION_EPISODE" record={episode} label={episode.situation} />
          }
        />
      ),
    })),
    ...(actions ?? []).map((action) => ({
      key: `a-${action.id}`,
      area: 'Ação',
      date: action.actionDate,
      createdAt: action.createdAt,
      item: { type: 'ACTION' as const, id: action.id },
      label: action.name,
      card: (
        <ActionCard
          action={action}
          readOnly
          patientId={patientId}
          footer={<ReadControl patientId={patientId} type="ACTION" record={action} label={action.name} />}
        />
      ),
    })),
    // "Sobre mim" (DEC-082): entra pelo dia em que mudou.
    ...(aboutMe ?? []).map((about) => ({
      key: `s-${about.id}`,
      area: 'Sobre mim',
      date: todayInAppZone(new Date(about.updatedAt)),
      createdAt: about.updatedAt,
      item: { type: 'ABOUT_ME' as const, id: about.id },
      label: 'Sobre mim',
      card: (
        <AboutMeCard
          aboutMe={about}
          footer={<ReadControl patientId={patientId} type="ABOUT_ME" record={about} label="Sobre mim" />}
        />
      ),
    })),
    // Meus Planos (DEC-095): o nome do plano no topo do cartão, porque a visão junta vários planos.
    ...(planEntries ?? []).map((entry) => ({
      key: `p-${entry.id}`,
      area: 'Meus Planos',
      date: entry.entryDate,
      createdAt: entry.createdAt,
      item: { type: 'PLAN_ENTRY' as const, id: entry.id },
      label: entry.planTitle,
      card: (
        <PlanEntryCard
          entry={entry}
          readOnly
          patientId={patientId}
          showPlan
          footer={<ReadControl patientId={patientId} type="PLAN_ENTRY" record={entry} label={entry.planTitle} />}
        />
      ),
    })),
  ].filter(({ item: { type, id } }) => !priorityKeys.has(`${type}:${id}`)).sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));

  const eligible: ReadItem[] = [
    ...(priorities?.records ?? []).filter((record) => record.readStatus && record.readStatus !== 'LIDO').map(({ type, id }) => ({ type, id })),
    ...entries.map(({ item }) => item),
  ];
  const selectedItems = eligible.filter((item) => selected.has(readItemKey(item)));
  // Descarte escolhas que saíram da lista durante uma atualização ou mudança de permissão.
  if (selectedItems.length !== selected.size) {
    setSelected(new Set(selectedItems.map(readItemKey)));
  }
  const stopSelection = () => {
    setSelecting(false);
    setSelected(new Set());
    titleRef.current?.focus();
  };
  const toggleSelection = (item: ReadItem) => {
    const key = readItemKey(item);
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else if (next.size < MAX_SELECTED_READ_ITEMS) next.add(key);
      return next;
    });
  };
  useEffect(() => {
    if (selecting) titleRef.current?.focus();
  }, [selecting]);

  const pendingCount = entries.length;
  const previousCount = useRef(pendingCount);
  // Marcar tira o registro da lista e, com ele, o botão que tinha o foco. Sem isso o foco cairia no
  // começo da página; vai para o título da visão, de onde dá para seguir lendo. Quando "Carregar mais"
  // traz uma página nova (e na última página o próprio botão some), o foco vai para o primeiro item novo.
  useEffect(() => {
    if (focusFromIndexRef.current !== null && pendingCount > focusFromIndexRef.current) {
      const items = listRef.current?.querySelectorAll<HTMLLIElement>(':scope > li');
      items?.[focusFromIndexRef.current]?.focus();
      focusFromIndexRef.current = null;
    } else if (focusFromIndexRef.current !== null && !query.isFetchingNextPage && !query.hasNextPage && !query.isFetchNextPageError) {
      titleRef.current?.focus();
      focusFromIndexRef.current = null;
    } else if (
      pendingCount < previousCount.current &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      titleRef.current?.focus();
    }
    previousCount.current = pendingCount;
  }, [pendingCount, query.hasNextPage, query.isFetchingNextPage, query.isFetchNextPageError]);

  const handleFilterSelect = (nextType: ReadType | null) => {
    if (nextType === filterType) return;
    if (selecting) setSelected(new Set());
    setFilterNotice(null);
    onFilterChange(nextType);
  };

  // Quando o tipo filtrado zera (ou deixa de estar liberado), volta automaticamente para "Todos".
  const shouldResetFilter = Boolean(activeFilter && activeCount !== null && activeCount === 0);
  if (shouldResetFilter && totalUnread > 0 && activeFilter) {
    const nextNotice = `Não há mais registros de ${activeFilter.label} para ler. Mostrando todos os tipos.`;
    if (filterNotice !== nextNotice) setFilterNotice(nextNotice);
  }
  useEffect(() => {
    if (!shouldResetFilter) return;
    onFilterChange(null);
  }, [shouldResetFilter, onFilterChange]);

  const back = (
    <Button variant="ghost" className="self-start px-0 underline" onClick={onBack}>
      ‹ Voltar ao ciclo
    </Button>
  );
  const priorityPanel = priorities && <SessionPrioritiesPanel data={priorities} patientId={patientId} />;
  const filterBar = availableFilters.length >= 2 && (
    <div role="group" aria-label="Filtrar por tipo de registro" className="flex flex-wrap gap-2">
      <Button
        variant={filterType === null ? 'primary' : 'secondary'}
        aria-pressed={filterType === null}
        className="min-h-10 px-3! py-1.5! text-sm"
        onClick={() => handleFilterSelect(null)}
      >
        <span>Todos</span>
        <span
          aria-hidden="true"
          className="rounded-full bg-bg px-1.5 text-xs font-semibold text-text tabular-nums"
        >
          {totalUnread}
        </span>
        <span className="sr-only">
          , {totalUnread} {totalUnread === 1 ? 'registro' : 'registros'}
        </span>
      </Button>
      {availableFilters.map((opt) => {
        const count = counts?.[opt.countKey] ?? 0;
        const pressed = filterType === opt.type;
        return (
          <Button
            key={opt.type}
            variant={pressed ? 'primary' : 'secondary'}
            aria-pressed={pressed}
            className="min-h-10 px-3! py-1.5! text-sm"
            onClick={() => handleFilterSelect(pressed ? null : opt.type)}
          >
            <span>{opt.label}</span>
            <span
              aria-hidden="true"
              className="rounded-full bg-bg px-1.5 text-xs font-semibold text-text tabular-nums"
            >
              {count}
            </span>
            <span className="sr-only">
              , {count} {count === 1 ? 'registro' : 'registros'}
            </span>
          </Button>
        );
      })}
    </div>
  );

  if (query.isPending && !lastCounts) {
    return (
      <>
        {back}
        {priorityPanel}
        <p className="text-muted" aria-busy="true">
          Carregando os registros…
        </p>
      </>
    );
  }

  if (query.isError && !query.data) {
    return (
      <>
        {back}
        {priorityPanel}
        <Alert tone="attention">
          <div className="flex flex-col gap-3">
            <p>Não conseguimos carregar os registros para ler. Confira sua conexão e tente de novo.</p>
            <div>
              <Button variant="secondary" onClick={() => query.refetch()}>
                Tentar de novo
              </Button>
            </div>
          </div>
        </Alert>
      </>
    );
  }

  return (
    <ReadSelectionContext.Provider value={selecting ? { selected, toggle: toggleSelection } : null}>
    <section aria-labelledby="to-read-view-title" className={`flex flex-col gap-4 sm:gap-6 ${selecting ? '[&_*]:scroll-mt-48 sm:[&_*]:scroll-mt-32' : ''}`}>
      {back}
      <div className="flex flex-col gap-1">
        <h2 id="to-read-view-title" ref={titleRef} tabIndex={-1} className="text-2xl font-bold focus:outline-none">
          Para ler
        </h2>
        <p className="text-muted">Os registros para ler, ou que mudaram depois que você leu, de qualquer data.</p>
      </div>
      {filterBar}
      <p role="status" className="text-sm text-muted empty:sr-only">
        {filterNotice}
      </p>
      {query.isPending ? (
        <p className="text-muted" aria-busy="true">
          Carregando os registros…
        </p>
      ) : (
        <>
      <div className={selecting ? 'sticky top-2 z-10 flex flex-col items-stretch gap-2 rounded-lg border border-border bg-surface p-3 shadow-soft sm:flex-row sm:flex-wrap sm:items-center' : 'flex flex-wrap items-center gap-2'}>
        {selecting && <p role="status" className="w-full text-sm font-medium sm:w-auto sm:flex-1">{selectedItems.length} {selectedItems.length === 1 ? 'selecionado' : 'selecionados'}</p>}
        <MarkAllRead patientId={patientId} items={selecting ? selectedItems : entries.map((entry) => entry.item)}
          remainingOnly={Boolean(priorities?.records.length)} selectedOnly={selecting} filterLabel={activeFilter?.label} onMarked={selecting ? stopSelection : undefined} />
        {selecting ? (
          <Button variant="ghost" className="w-full max-w-full whitespace-normal sm:w-auto" onClick={stopSelection}>Cancelar seleção</Button>
        ) : eligible.length > 0 && (
          <Button variant="secondary" onClick={() => setSelecting(true)}>Selecionar registros</Button>
        )}
        {selecting && selectedItems.length === MAX_SELECTED_READ_ITEMS && <p className="w-full text-sm text-muted">Até {MAX_SELECTED_READ_ITEMS} registros por vez.</p>}
      </div>
      {priorityPanel}
      {Boolean(priorities?.records.length) && entries.length > 0 && <h3 className="font-semibold">Demais registros</h3>}
      {entries.length === 0 && !query.hasNextPage && !query.isFetchNextPageError ? (
        <EmptyState>
          {priorities?.records.length ? 'Os registros desta lista estão na pauta acima.' : `Você já leu todos os registros de ${firstName}.`}
        </EmptyState>
      ) : (
        <>
          <ol ref={listRef} className="cascade-list flex flex-col gap-4 sm:gap-6">
            {entries.map((entry) => (
              <li
                key={entry.key}
                tabIndex={-1}
                className={`flex flex-col gap-2 focus:outline-none ${selecting && selected.has(readItemKey(entry.item)) ? 'rounded-lg bg-primary/10 ring-1 ring-primary' : ''}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-muted first-letter:uppercase">
                    {entry.area} · {formatShortDay(entry.date)}
                  </p>
                  <ReadSelectionCheckbox item={entry.item} label={`${entry.area}: ${entry.label}`} />
                </div>
                {entry.card}
              </li>
            ))}
          </ol>
          {query.isFetchNextPageError ? (
            <Alert tone="attention">
              <div className="flex flex-col gap-3">
                <p>Não conseguimos carregar mais registros. Confira sua conexão e tente de novo.</p>
                <div>
                  <Button
                    variant="secondary"
                    disabled={query.isFetchingNextPage}
                    onClick={() => {
                      focusFromIndexRef.current = entries.length;
                      void query.fetchNextPage();
                    }}
                  >
                    {query.isFetchingNextPage ? 'Carregando mais…' : 'Tentar de novo'}
                  </Button>
                </div>
              </div>
            </Alert>
          ) : query.hasNextPage ? (
            <div>
              <Button
                variant="secondary"
                disabled={query.isFetchingNextPage}
                onClick={() => {
                  focusFromIndexRef.current = entries.length;
                  void query.fetchNextPage();
                }}
              >
                {query.isFetchingNextPage ? 'Carregando mais…' : 'Carregar mais'}
              </Button>
            </div>
          ) : null}
        </>
      )}
        </>
      )}
    </section>
    </ReadSelectionContext.Provider>
  );
}

// Os itens ainda para ler de uma lista aberta, para o "Marcar todos" (DEC-058).
function pendingItems(type: ReadType, records: WithRead<{ id: string }>[]): ReadItem[] {
  return records.filter(isPending).map((record) => ({ type, id: record.id }));
}

type ThoughtsTabProps = {
  patientId: string;
  consented: boolean;
  query: ReturnType<typeof usePatientThoughtRecords>;
  range: DateRange;
  scope: PeriodScope;
  today: string;
};

// Registro de Pensamentos do paciente, só leitura (DEC-040). Só os dias com registro aparecem.
function ThoughtsTab({ patientId, consented, query, range, scope, today }: ThoughtsTabProps) {
  if (!consented) return <PrivacyConsentGate area="thoughtRecords" audience="therapist" />;

  if (query.isPending) {
    return (
      <p className="text-muted" aria-busy="true">
        Carregando os registros…
      </p>
    );
  }

  if (query.isError) {
    return (
      <Alert tone="attention">
        <div className="flex flex-col gap-3">
          <p>Não conseguimos carregar este período. Confira sua conexão e tente de novo.</p>
          <div>
            <Button variant="secondary" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </div>
        </div>
      </Alert>
    );
  }

  const records = query.data;
  if (records.length === 0) {
    return (
      <EmptyState>
        Nenhum registro de pensamentos {inPeriod(scope)}.
      </EmptyState>
    );
  }

  const recorded = new Set(records.map((r) => r.situationDate));
  const days = daysInRange(range).filter((day) => recorded.has(day));
  return (
    <>
      <MarkAllRead patientId={patientId} items={pendingItems('THOUGHT_RECORD', records)} />
      <ol className="cascade-list flex flex-col gap-4 sm:gap-6">
        {days.map((day) => (
          <ThoughtsDay
            key={day}
            patientId={patientId}
            day={day}
            records={records.filter((r) => r.situationDate === day)}
            today={today}
          />
        ))}
      </ol>
    </>
  );
}

type ThoughtsDayProps = {
  patientId: string;
  day: string;
  records: WithRead<ThoughtRecord>[];
  today: string;
};

function ThoughtsDay({ patientId, day, records, today }: ThoughtsDayProps) {
  return (
    <li className="flex flex-col gap-2 sm:gap-3">
      <h3 className="font-semibold first-letter:uppercase sm:text-lg">
        {formatDayHeading(day)}
        {day === today && (
          <span className="ml-2 rounded-sm bg-primary px-2 py-0.5 text-sm font-medium text-on-primary">hoje</span>
        )}
      </h3>
      <div className="flex flex-col gap-3">
        {records.map((record) => (
          <ThoughtRecordCard
            key={record.id}
            record={record}
            readOnly
            patientId={patientId}
            footer={
              <ReadControl patientId={patientId} type="THOUGHT_RECORD" record={record} label={record.situation} />
            }
          />
        ))}
      </div>
    </li>
  );
}

type TensionTabProps = {
  patientId: string;
  consented: boolean;
  query: ReturnType<typeof usePatientTensionEpisodes>;
  range: DateRange;
  scope: PeriodScope;
  today: string;
  appointmentDays: string[];
};

// Episódios de tensão do paciente, só leitura (DEC-043): o gráfico do período e, embaixo, os dias
// com episódio.
function TensionTab({ patientId, consented, query, range, scope, today, appointmentDays }: TensionTabProps) {
  if (!consented) return <PrivacyConsentGate area="tensionEpisodes" audience="therapist" />;

  if (query.isPending) {
    return (
      <p className="text-muted" aria-busy="true">
        Carregando os registros…
      </p>
    );
  }

  if (query.isError) {
    return (
      <Alert tone="attention">
        <div className="flex flex-col gap-3">
          <p>Não conseguimos carregar este período. Confira sua conexão e tente de novo.</p>
          <div>
            <Button variant="secondary" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </div>
        </div>
      </Alert>
    );
  }

  const episodes = query.data;
  if (episodes.length === 0) {
    return (
      <EmptyState>
        Nenhum episódio de tensão {inPeriod(scope)}.
      </EmptyState>
    );
  }

  const recorded = new Set(episodes.map((e) => e.episodeDate));
  const days = daysInRange(range).filter((day) => recorded.has(day));
  return (
    <>
      <TensionChart episodes={episodes} range={range} appointmentDays={appointmentDays} period={onPeriod(scope)} />
      <MarkAllRead patientId={patientId} items={pendingItems('TENSION_EPISODE', episodes)} />
      <ol className="cascade-list flex flex-col gap-4 sm:gap-6">
        {days.map((day) => (
          <TensionDay
            key={day}
            patientId={patientId}
            day={day}
            episodes={episodes.filter((e) => e.episodeDate === day)}
            today={today}
          />
        ))}
      </ol>
    </>
  );
}

type TensionDayProps = {
  patientId: string;
  day: string;
  episodes: WithRead<TensionEpisode>[];
  today: string;
};

function TensionDay({ patientId, day, episodes, today }: TensionDayProps) {
  return (
    <li className="flex flex-col gap-2 sm:gap-3">
      <h3 className="font-semibold first-letter:uppercase sm:text-lg">
        {formatDayHeading(day)}
        {day === today && (
          <span className="ml-2 rounded-sm bg-primary px-2 py-0.5 text-sm font-medium text-on-primary">hoje</span>
        )}
      </h3>
      <div className="flex flex-col gap-3">
        {episodes.map((episode) => (
          <TensionEpisodeCard
            key={episode.id}
            episode={episode}
            readOnly
            patientId={patientId}
            footer={
              <ReadControl patientId={patientId} type="TENSION_EPISODE" record={episode} label={episode.situation} />
            }
          />
        ))}
      </div>
    </li>
  );
}

type ActionsTabProps = {
  patientId: string;
  consented: boolean;
  query: ReturnType<typeof usePatientActions>;
  range: DateRange;
  scope: PeriodScope;
  today: string;
};

// Ação do paciente, só leitura (DEC-052): a meta do ciclo, os dias com ação e o gráfico.
function ActionsTab({ patientId, consented, query, range, scope, today }: ActionsTabProps) {
  if (!consented) return <PrivacyConsentGate area="actions" audience="therapist" />;

  if (query.isPending) {
    return (
      <p className="text-muted" aria-busy="true">
        Carregando os registros…
      </p>
    );
  }

  if (query.isError) {
    return (
      <Alert tone="attention">
        <div className="flex flex-col gap-3">
          <p>Não conseguimos carregar este período. Confira sua conexão e tente de novo.</p>
          <div>
            <Button variant="secondary" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </div>
        </div>
      </Alert>
    );
  }

  const actions = query.data;
  const recorded = new Set(actions.map((a) => a.actionDate));
  const days = daysInRange(range).filter((day) => recorded.has(day));
  return (
    <>
      {scope === 'cycle' && <CycleGoal actions={actions} range={range} />}
      <MarkAllRead patientId={patientId} items={pendingItems('ACTION', actions)} />
      {actions.length === 0 ? (
        <EmptyState>
          Nenhuma ação {inPeriod(scope)}.
        </EmptyState>
      ) : (
        <ol className="cascade-list flex flex-col gap-4 sm:gap-6">
          {days.map((day) => (
            <li key={day} className="flex flex-col gap-2 sm:gap-3">
              <h3 className="font-semibold first-letter:uppercase sm:text-lg">
                {formatDayHeading(day)}
                {day === today && (
                  <span className="ml-2 rounded-sm bg-primary px-2 py-0.5 text-sm font-medium text-on-primary">
                    hoje
                  </span>
                )}
              </h3>
              <div className="flex flex-col gap-3">
                {actions
                  .filter((a) => a.actionDate === day)
                  .map((action) => (
                    <ActionCard
                      key={action.id}
                      action={action}
                      readOnly
                      patientId={patientId}
                      footer={<ReadControl patientId={patientId} type="ACTION" record={action} label={action.name} />}
                    />
                  ))}
              </div>
            </li>
          ))}
        </ol>
      )}
      <ActionChart actions={actions} period={onPeriod(scope)} />
    </>
  );
}

// "Sobre a Paula" (DEC-082): o que o paciente contou no "Sobre mim", só leitura, com o "Lido" dela.
// Sem o aceite da versão do aviso que o cita, o pedido de aceite no lugar.
function PatientAboutMe({
  patientId,
  firstName,
  consented,
}: {
  patientId: string;
  firstName: string;
  consented: boolean;
}) {
  const query = usePatientAboutMe(patientId, consented);
  const about = query.data;
  // O aceite numa janela: a página pode já ter o pedido grande numa aba, e dois iguais confundem.
  const [askConsent, setAskConsent] = useState(false);

  return (
    <section aria-labelledby="patient-about-title" className="flex flex-col gap-3">
      <h2 id="patient-about-title" tabIndex={-1} className="text-lg font-semibold break-words">
        Sobre {firstName}
      </h2>
      {!consented ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-muted">
            Para ler o “Sobre mim” de {firstName}, aceite a versão nova do aviso de privacidade.
          </p>
          <Button variant="secondary" onClick={() => setAskConsent(true)}>
            Ler e aceitar
          </Button>
          {askConsent && (
            <Dialog title="“Sobre mim”" onClose={() => setAskConsent(false)}>
              <PrivacyConsentGate
                area="aboutMe"
                audience="therapist"
                onCancel={() => setAskConsent(false)}
                onAccepted={() => setAskConsent(false)}
              />
            </Dialog>
          )}
        </div>
      ) : query.isPending ? (
        <p className="text-muted" aria-busy="true">
          Carregando…
        </p>
      ) : query.isError ? (
        <Alert tone="attention">Não conseguimos carregar o “Sobre mim”. Confira sua conexão e tente de novo.</Alert>
      ) : about ? (
        <AboutMeCard
          aboutMe={about}
          footer={<ReadControl patientId={patientId} type="ABOUT_ME" record={about} label="Sobre mim" />}
        />
      ) : (
        <p className="break-words text-muted">{firstName} ainda não escreveu no “Sobre mim”.</p>
      )}
    </section>
  );
}
