import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { HomeShortcuts } from '../features/home-shortcuts/home-shortcuts';
import { DailyPhraseCard } from '../features/phrases/phrase-components';
import { readHomeLayout } from '../features/home-layout/home-layout-storage';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { OwnSessionPriorities } from '../features/session-priorities/session-priorities';
import { useSession } from '../features/auth/use-session';
import { useAccessibility } from '../features/profile/use-profile';
import { isFinal, type Activity } from '../features/activities/activities-api';
import { ActivityCard, type ActivityAction } from '../features/activities/activity-card';
import {
  CompleteActivityDialog,
  CreateActivityDialog,
  DeleteActivityDialog,
  EditActivityDialog,
  NotDoneDialog,
  StartActivityDialog,
} from '../features/activities/activity-dialogs';
import { useRangeActivities } from '../features/activities/use-activities';
import { AppointmentsCard } from '../features/appointments/appointments-card';
import { sessionDays } from '../features/appointments/appointments-api';
import { useAgenda } from '../features/appointments/use-appointments';
import { NewLinkNotice } from '../features/links/new-link-notice';
import { NoticesCard } from '../features/notices/notices-card';
import { TodayCheckInCard } from '../features/daily-check-ins/today-check-in-card';
import { formatDayHeading, todayInAppZone } from '../features/activities/week';
import { WeekChart } from '../features/activities/week-chart';
import { PatientCycleSummary } from '../features/cycle/cycle-summary';
import { PeriodNav } from '../features/cycle/period-nav';
import { CycleReportButton } from '../features/cycle-report/cycle-report-button';
import { cycleQuery } from '../features/cycle/use-cycle';
import { usePeriod, type Period } from '../features/cycle/use-period';
import { daysInRange } from '../features/therapist/period';
import { MyPeriodSummaryCard } from '../features/summary/period-summary-card';
import { PatientAiSynthesisCard } from '../features/ai-synthesis/patient-ai-synthesis-card';
import { PatientJourneyCard } from '../features/ai-journey/patient-journey-card';
import { AREA_TITLE, summaryLinkClass, type SummaryArea } from '../features/summary/summary-format';
import { SavedFeedback } from '../components/ui/saved-feedback';
import { playSaveFeedback } from '../features/sounds/save-sound';
import { useSaveSoundUnlock } from '../features/sounds/use-save-sound-unlock';
import { useSavedRecordId, type SavedRecordPageState } from '../features/sounds/use-saved-record-id';
import { useNavigateWithoutAsking } from '../features/unsaved-changes/unsaved-changes-context';
import { ListLoading } from '../components/ui/list-loading';
import { EmptyState } from '../components/ui/empty-state';

type OpenDialog = { kind: 'create'; date: string } | { kind: ActivityAction; activity: Activity } | null;

// "Meus registros": o ciclo da consulta ou a semana de segunda a domingo (SPEC; DEC-050).
// O período fica na URL (?ciclo= ou ?semana=) para recarregar e voltar sem perder o lugar (DEC-029).
export function RecordsPage() {
  const { data: user } = useSession();
  const today = todayInAppZone();
  const { period, currentMonday, showCycle, showWeek } = usePeriod(cycleQuery, today);
  const firstName = user?.name.split(' ')[0];
  const layout = readHomeLayout(user?.id);
  const homeCards = {
    notices: <NoticesCard key="notices" />,
    appointments: <AppointmentsCard key="appointments" today={today} />,
    sleep: <TodayCheckInCard key="sleep" today={today} />,
  };

  return (
    <>
      <section className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold sm:text-4xl">Olá, {firstName}!</h1>
        <p className="text-muted sm:text-lg">Um espaço calmo para registrar suas atividades, no seu ritmo.</p>
        <Link to="/buscar" className="inline-flex min-h-11 self-start items-center font-medium text-primary-text underline underline-offset-4">
          Buscar nos registros
        </Link>
      </section>

      {/* Frase do dia (DEC-167), antes dos atalhos: um respiro na chegada. */}
      {user && <DailyPhraseCard key={`phrase:${user.id}`} userId={user.id} />}

      {user && <HomeShortcuts key={user.id} userId={user.id} />}

      <NewLinkNotice />

      {layout.order.filter((card) => !layout.hidden.includes(card)).map((card) => homeCards[card])}

      {period ? (
        <PeriodRecords
          period={period}
          today={today}
          currentMonday={currentMonday}
          collapseChart={layout.collapseChart}
          onCycle={showCycle}
          onWeek={showWeek}
        />
      ) : (
        <p className="text-muted" aria-busy="true">
          Carregando…
        </p>
      )}
    </>
  );
}

type PeriodRecordsProps = {
  period: Period;
  today: string;
  currentMonday: string;
  collapseChart: boolean;
  onCycle: (date: string | null) => void;
  onWeek: (monday: string) => void;
};

function PeriodRecords({ period, today, currentMonday, collapseChart, onCycle, onWeek }: PeriodRecordsProps) {
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Atividade que a pessoa acabou de concluir: o cartão dela ganha o retorno calmo (issue #93).
  const [savedId, setSavedId] = useSavedRecordId();
  const navigate = useNavigateWithoutAsking();
  const { data: user } = useSession();
  const { directLanguage } = useAccessibility();
  useSaveSoundUnlock();
  const days = daysInRange(period);
  const inCycle = period.mode === 'cycle';
  const here = inCycle ? 'neste ciclo' : 'nesta semana';

  // O período vai junto no "Ver registros" do resumo: as outras páginas usam o mesmo ?ciclo=/?semana=.
  const { search } = useLocation();
  const week = useRangeActivities(period);
  const activities = week.data ?? [];
  // Dias com sessão agendada ganham um selo (DEC-030, DEC-045).
  const appointmentDays = new Set(sessionDays(useAgenda({ from: period.from, to: period.to }).data));

  function close() {
    setDialog(null);
  }

  function done(message?: string) {
    setDialog(null);
    setNotice(message ?? null);
  }

  function openCreate(date: string) {
    setSavedId(null);
    setNotice(null);
    setDialog({ kind: 'create', date });
  }

  function confirmCreated(message?: string, activity?: Activity) {
    done(message);
    if (message || !activity || !isFinal(activity.status)) return;
    if (activity.activityDate < period.from || activity.activityDate > period.to) {
      // Mostra o cartão mesmo que a pessoa tenha alterado a data no formulário.
      const state: SavedRecordPageState = { savedId: activity.id };
      navigate(`/registros?${inCycle ? 'ciclo' : 'semana'}=${activity.activityDate}`, { state });
    } else {
      setSavedId(activity.id);
    }
    if (user) playSaveFeedback(user.id, 'record');
  }

  return (
    <>
      <section aria-labelledby="period-title" className="flex flex-col gap-5 sm:gap-6">
        <PeriodNav
          period={period}
          today={today}
          audience="patient"
          currentMonday={currentMonday}
          onCycle={(date) => {
            setNotice(null);
            onCycle(date);
          }}
          onWeek={(monday) => {
            setNotice(null);
            onWeek(monday);
          }}
          summary={<PatientCycleSummary range={period} />}
          actions={
            <>
              {period.isCurrent && (period.mode === 'cycle' || !period.hasCycle) && <CycleReportButton />}
              {/* No celular, o botão flutua no canto de baixo, ao alcance do polegar. */}
              <Button
                className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-10 shadow-soft sm:static sm:shadow-none"
                onClick={() => openCreate(days.includes(today) ? today : period.from)}
              >
                <span aria-hidden="true" className="text-xl leading-none sm:hidden">
                  +
                </span>
                Nova atividade
              </Button>
            </>
          }
        />

        <MyPeriodSummaryCard range={period} link={(area) => <AreaLink area={area} search={search} />} />

        <PatientAiSynthesisCard />

        <PatientJourneyCard />

        <OwnSessionPriorities sessionDate={!period.isCurrent ? period.cycle?.session?.date : undefined} />

        {notice && <Alert tone="attention">{notice}</Alert>}

        {week.isPending && (
          <ListLoading />
        )}

        {week.isError && (
          <Alert tone="attention">
            <div className="flex flex-col gap-3">
              <p>Não conseguimos carregar este período. Confira sua conexão e tente de novo.</p>
              <div>
                <Button variant="secondary" onClick={() => week.refetch()}>
                  Tentar de novo
                </Button>
              </div>
            </div>
          </Alert>
        )}

        {week.isSuccess && (
          <>
            {activities.length === 0 && (
              <EmptyState>
                {directLanguage
                  ? `Nenhuma atividade registrada ${here}.`
                  : `Nada registrado ${here} ainda. Que tal planejar algo pequeno?`}
              </EmptyState>
            )}

            {collapseChart ? (
              <details className="rounded-lg border border-border bg-surface p-3">
                <summary className="min-h-11 cursor-pointer py-2 font-medium text-primary-text">Gráfico de atividades</summary>
                <WeekChart activities={activities} period={inCycle ? 'no ciclo' : 'na semana'} />
              </details>
            ) : <WeekChart activities={activities} period={inCycle ? 'no ciclo' : 'na semana'} />}

            <ol className="cascade-list flex flex-col gap-2 sm:gap-6">
              {days.map((day) => {
                const ofDay = activities.filter((a) => a.activityDate === day);
                const isToday = day === today;
                return (
                  <li key={day} className="flex flex-col gap-2 sm:gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className={`font-semibold first-letter:uppercase sm:text-lg ${ofDay.length ? '' : 'text-muted'}`}
                      >
                        {formatDayHeading(day)}
                        {isToday && (
                          <span className="ml-2 rounded-sm bg-primary px-2 py-0.5 text-sm font-medium text-on-primary">
                            hoje
                          </span>
                        )}
                        {appointmentDays.has(day) && (
                          <span className="ml-2 rounded-sm border border-primary px-2 py-0.5 text-sm font-medium text-primary-text">
                            consulta
                          </span>
                        )}
                      </h3>
                      <Button
                        variant="ghost"
                        className="px-3 text-2xl"
                        aria-label={`Adicionar atividade em ${formatDayHeading(day)}`}
                        onClick={() => openCreate(day)}
                      >
                        +
                      </Button>
                    </div>
                    {ofDay.length > 0 && (
                      <div className="flex flex-col gap-3">
                        {ofDay.map((activity) => (
                          <SavedFeedback key={activity.id} saved={savedId === activity.id}>
                            <ActivityCard
                              activity={activity}
                              today={today}
                              onAction={(kind, a) => {
                                setNotice(null);
                                setSavedId(null);
                                setDialog({ kind, activity: a });
                              }}
                            />
                          </SavedFeedback>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </section>

      {dialog?.kind === 'create' && <CreateActivityDialog initialDate={dialog.date} onClose={close} onDone={confirmCreated} />}
      {dialog?.kind === 'edit' && <EditActivityDialog activity={dialog.activity} onClose={close} onDone={done} />}
      {dialog?.kind === 'start' && <StartActivityDialog activity={dialog.activity} onClose={close} onDone={done} />}
      {dialog?.kind === 'complete' && (
        <CompleteActivityDialog
          activity={dialog.activity}
          onClose={close}
          onDone={(message) => {
            done(message);
            // Com aviso, só parte gravou (DEC-029): sem o retorno de concluído.
            if (!message) {
              setSavedId(dialog.activity.id);
              if (user) playSaveFeedback(user.id, 'complete');
            }
          }}
        />
      )}
      {dialog?.kind === 'notDone' && <NotDoneDialog activity={dialog.activity} onClose={close} onDone={(message) => {
        done(message);
        if (!message) {
          setSavedId(dialog.activity.id);
          if (user) playSaveFeedback(user.id, 'record');
        }
      }} />}
      {dialog?.kind === 'delete' && <DeleteActivityDialog activity={dialog.activity} onClose={close} onDone={done} />}
    </>
  );
}

// No "Meu resumo", cada área abre a própria página, no mesmo período. As atividades já estão aqui.
const AREA_PATH: Record<SummaryArea, string | null> = {
  activities: null,
  thoughtRecords: '/pensamentos',
  tensionEpisodes: '/tensao',
  actions: '/acao',
  plans: '/planos',
  sleepMood: '/sono-humor',
  medication: '/sono-humor',
  medications: '/sono-humor',
};

function AreaLink({ area, search }: { area: SummaryArea; search: string }) {
  const path = AREA_PATH[area];
  if (!path) return null;
  return (
    <Link to={`${path}${search}`} className={summaryLinkClass}>
      Ver registros<span className="sr-only"> de {AREA_TITLE[area]}</span>
    </Link>
  );
}
