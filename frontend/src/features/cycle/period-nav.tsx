import type { ReactNode } from 'react';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { addDays, formatDayMonth, formatWeekRange, yearsSince } from '../activities/week';
import { useAccessibility } from '../profile/use-profile';
import { countdown, CYCLE_MAX_DAYS, type Audience } from './cycle-format';
import type { Period } from './use-period';

// Cabeçalho do período (DEC-050): alternância Ciclo | Semana, setas, título e, no ciclo, quantos
// dias faltam para a consulta e o resumo do que foi registrado.

type PeriodNavProps = {
  period: Period;
  today: string;
  audience: Audience;
  onCycle: (date: string | null) => void;
  onWeek: (monday: string) => void;
  currentMonday: string;
  // Botões da tela, ao lado das setas (ex.: "Nova atividade").
  actions?: ReactNode;
  summary?: ReactNode;
};

export function PeriodNav({ period, today, audience, onCycle, onWeek, currentMonday, actions, summary }: PeriodNavProps) {
  const { noTimePressure } = useAccessibility();
  const { cycle, monday } = period;
  const inCycle = period.mode === 'cycle' && cycle !== null;

  let title: string;
  let subtitle: string | null = null;
  if (inCycle) {
    title = cycle.session ? `Consulta de ${formatDayMonth(cycle.session.date, { today })}` : 'Desde a última consulta';
    const end = !cycle.session && cycle.to === today ? 'hoje' : formatDayMonth(cycle.to, { today });
    subtitle = `${formatDayMonth(cycle.from, { today })} a ${end}`;
  } else {
    title = formatWeekRange(monday!, { today });
  }
  // DEC-120: ao voltar a um período de 1 ano atrás ou mais, uma orientação neutra embaixo do título.
  const years = yearsSince(inCycle ? cycle.to : addDays(monday!, 6), today);
  const ago = years >= 1 ? `há ${years === 1 ? '1 ano' : `${years} anos`}` : null;
  const note =
    !noTimePressure && inCycle && (cycle.session || cycle.completedSessionToday)
      ? countdown(cycle.session, today, audience, cycle.completedSessionToday)
      : null;
  const canOpenCompletedCycle = inCycle && cycle.completedSessionToday !== null && cycle.previous !== null;

  const previous = inCycle ? cycle.previous : addDays(monday!, -7);
  const next = inCycle ? cycle.next : addDays(monday!, 7);
  const go = (target: string) => (inCycle ? onCycle(target) : onWeek(target));

  return (
    <div className="flex flex-col gap-3">
      {period.hasCycle && (
        <div role="group" aria-label="Período" className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant={inCycle ? 'primary' : 'secondary'} aria-pressed={inCycle} onClick={() => onCycle(null)}>
            Ciclo
          </Button>
          <Button variant={inCycle ? 'secondary' : 'primary'} aria-pressed={!inCycle} onClick={() => onWeek(currentMonday)}>
            Semana
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-between">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            className="px-3 text-2xl"
            aria-label={inCycle ? 'Ciclo anterior' : 'Semana anterior'}
            disabled={!previous}
            onClick={() => previous && go(previous)}
          >
            ‹
          </Button>
          <div className="flex min-w-40 flex-col items-center text-center">
            <h2 id="period-title" className="text-2xl font-bold" aria-live="polite">
              {title}
            </h2>
            {subtitle && <p className="text-muted">{subtitle}</p>}
            {ago && <p className="text-sm text-muted">{ago}</p>}
          </div>
          <Button
            variant="ghost"
            className="px-3 text-2xl"
            aria-label={inCycle ? 'Próximo ciclo' : 'Próxima semana'}
            disabled={!next}
            onClick={() => next && go(next)}
          >
            ›
          </Button>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {!period.isCurrent && (
            <Button variant="secondary" onClick={() => (inCycle ? onCycle(null) : onWeek(currentMonday))}>
              {inCycle ? 'Voltar para o ciclo atual' : 'Voltar para esta semana'}
            </Button>
          )}
          {actions}
        </div>
      </div>

      {(note || canOpenCompletedCycle) && (
        <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          {note && <p className="text-center sm:text-left">{note}</p>}
          {canOpenCompletedCycle && (
            <Button variant="secondary" onClick={() => onCycle(cycle.previous!)}>
              Ver ciclo dessa consulta
            </Button>
          )}
        </div>
      )}
      {inCycle && cycle.truncated && (
        <Alert>
          Este ciclo passou de {CYCLE_MAX_DAYS} dias. Mostramos os {CYCLE_MAX_DAYS} dias mais recentes.
        </Alert>
      )}
      {inCycle && summary}
    </div>
  );
}
