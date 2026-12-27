import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { useMediaQuery } from '../lib/use-media-query';
import {
  addDays, formatDayHeading, formatShortDay, formatWeekRange, nowTimeInAppZone, startOfWeek, todayInAppZone, weekDays,
} from '../features/activities/week';
import { getApiError } from '../features/auth/auth-api';
import { PracticeAccess } from '../features/practice/practice-access';
import { fetchPracticeConsultations, type PracticeConsultation } from '../features/practice/practice-agenda-api';
import { practiceKey } from '../features/practice/practice-api';
import { ChargeDialog } from '../features/practice/practice-charge-dialog';
import { ConsultationDetails, ConsultationForm } from '../features/practice/practice-consultation-dialog';
import type { PracticeFinanceEntry } from '../features/practice/practice-finance-api';

const inviteLabel = {
  PRIVATE: 'Só no Consultório',
  PENDING: 'Convite pendente',
  ACCEPTED: 'Convite aceito',
  DECLINED: 'Convite recusado',
  EXPIRED: 'Convite expirado',
};
// Lembrete discreto: só na consulta que já começou e ainda não tem registro finalizado (DEC-200).
const noteReminder = { NONE: 'Sem registro de sessão', DRAFT: 'Registro em rascunho', FINAL: '' };
type ShowDialog = { kind: 'new' } | { kind: 'detail' | 'move'; item: PracticeConsultation }
  | { kind: 'charge'; item: PracticeConsultation; entry: PracticeFinanceEntry };

function ConsultationSlot({ item, onOpen }: { item: PracticeConsultation; onOpen: (button: HTMLButtonElement) => void }) {
  const time = `${nowTimeInAppZone(new Date(item.startsAt))}–${nowTimeInAppZone(new Date(item.endsAt))}`;
  const [now] = useState(Date.now);
  const reminder = item.noteStatus && Date.parse(item.startsAt) <= now ? noteReminder[item.noteStatus] : '';
  return (
    <button type="button" onClick={(event) => onOpen(event.currentTarget)}
      className="flex min-h-11 min-w-0 flex-col gap-1 rounded-md border border-border bg-surface p-2.5 text-left hover:bg-bg focus-visible:ring-2 focus-visible:ring-primary">
      <span className="text-sm tabular-nums text-muted">{time}</span>
      <span className="font-semibold [overflow-wrap:anywhere]">{item.name}</span>
      <span className={`text-sm leading-snug ${item.status === 'ACCEPTED' ? 'text-primary-text' : 'text-muted'}`}>{inviteLabel[item.status]}</span>
      {reminder && <span className="text-sm leading-snug text-muted">{reminder}</span>}
    </button>
  );
}

function PracticeAgenda({ userId }: { userId: string }) {
  const wide = useMediaQuery('(min-width: 768px)');
  const [selectedView, setSelectedView] = useState<'day' | 'week'>();
  const [date, setDate] = useState(todayInAppZone);
  const [dialog, setDialog] = useState<ShowDialog>();
  const [feedback, setFeedback] = useState('');
  const trigger = useRef<HTMLButtonElement | null>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const dayButton = useRef<HTMLButtonElement>(null);
  const focusAfterClose = useRef(false);
  const view = selectedView ?? (wide ? 'week' : 'day');
  const from = view === 'day' ? date : startOfWeek(date);
  const to = view === 'day' ? date : addDays(from, 6);
  const client = useQueryClient();
  const agenda = useQuery({
    queryKey: [...practiceKey(userId), 'consultations', from, to],
    queryFn: ({ signal }) => fetchPracticeConsultations(from, to, signal),
    retry: false,
    gcTime: 0,
    refetchInterval: 30_000,
  });
  const denied = agenda.isError && getApiError(agenda.error).status === 403;
  useEffect(() => {
    if (denied) void client.invalidateQueries({ queryKey: [...practiceKey(userId), 'notice'] });
  }, [denied, client, userId]);
  useEffect(() => {
    if (!dialog && focusAfterClose.current) {
      focusAfterClose.current = false;
      (trigger.current?.isConnected ? trigger.current : newButton.current)?.focus();
    }
  }, [dialog]);

  const events = new Map<string, PracticeConsultation[]>();
  for (const item of agenda.data ?? []) {
    const day = todayInAppZone(new Date(item.startsAt));
    const entries = events.get(day) ?? [];
    entries.push(item);
    events.set(day, entries);
  }
  const visibleDays = view === 'day' ? [date] : weekDays(from);

  function close() {
    focusAfterClose.current = true;
    setDialog(undefined);
  }

  function saved(day: string, label: string) {
    trigger.current = newButton.current;
    setDate(day);
    setFeedback(label);
    close();
  }

  if (denied) return <Alert tone="attention">{getApiError(agenda.error).message}</Alert>;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" className="px-3" aria-label="Período anterior" onClick={() => setDate(addDays(date, view === 'week' ? -7 : -1))}>‹</Button>
          <Button variant="secondary" className="px-3" aria-label="Próximo período" onClick={() => setDate(addDays(date, view === 'week' ? 7 : 1))}>›</Button>
          <p className="font-semibold first-letter:uppercase" aria-live="polite">{view === 'day' ? formatDayHeading(date) : formatWeekRange(from)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button ref={dayButton} variant={view === 'day' ? 'primary' : 'secondary'} aria-pressed={view === 'day'} onClick={() => setSelectedView('day')}>Dia</Button>
          <Button variant={view === 'week' ? 'primary' : 'secondary'} aria-pressed={view === 'week'} onClick={() => setSelectedView('week')}>Semana</Button>
          <Button ref={newButton} onClick={(event) => { trigger.current = event.currentTarget; setFeedback(''); setDialog({ kind: 'new' }); }}>Nova consulta</Button>
        </div>
      </div>
      {agenda.isPending && <p role="status" className="text-muted">Carregando consultas…</p>}
      {agenda.isError && <Alert tone="attention">{getApiError(agenda.error).message}</Alert>}
      {agenda.isSuccess && agenda.data.length === 0 && <p className="text-muted">Nenhuma consulta {view === 'day' ? 'neste dia' : 'nesta semana'}.</p>}
      {agenda.isSuccess && agenda.data.length > 0 && (
        <div className={`grid min-w-0 gap-2 ${view === 'week' ? 'md:grid-cols-7' : ''}`} aria-label="Horários do Consultório">
          {visibleDays.map((day) => {
            const items = events.get(day) ?? [];
            return (
              <section key={day} className={`grid min-w-0 content-start gap-2 ${items.length === 0 ? 'hidden md:grid' : ''}`}>
                {view === 'week' && <Button variant="secondary" className="w-full justify-start px-2 capitalize"
                  aria-label={`Abrir ${formatDayHeading(day)}`} onClick={() => {
                    setDate(day); setSelectedView('day'); dayButton.current?.focus();
                  }}>{formatShortDay(day, { year: false })}</Button>}
                {items.map((item) => <ConsultationSlot item={item} key={item.id} onOpen={(button) => {
                  trigger.current = button;
                  setFeedback('');
                  setDialog({ kind: 'detail', item });
                }} />)}
              </section>
            );
          })}
        </div>
      )}
      <p role="status" className="text-sm text-primary-text empty:sr-only">{feedback}</p>
      {dialog?.kind === 'new' && <ConsultationForm userId={userId} date={date < todayInAppZone() ? todayInAppZone() : date} onClose={close} onSaved={saved} />}
      {dialog?.kind === 'detail' && <ConsultationDetails userId={userId} item={dialog.item}
        status={inviteLabel[dialog.item.status]} onEdit={() => setDialog({ kind: 'move', item: dialog.item })}
        onClose={close} onCancelled={() => saved(date, 'Consulta desmarcada.')}
        onCharge={(entry) => setDialog({ kind: 'charge', item: dialog.item, entry })} />}
      {dialog?.kind === 'charge' && <ChargeDialog entry={dialog.entry} userId={userId}
        onClose={() => setDialog({ kind: 'detail', item: dialog.item })}
        onSaved={(label) => { setFeedback(label); close(); }} />}
      {dialog?.kind === 'move' && <ConsultationForm userId={userId} date={date} existing={dialog.item} onClose={close} onSaved={saved} />}
    </>
  );
}

export function PracticeAgendaPage() {
  return <PracticeAccess title="Agenda">{(userId) => <PracticeAgenda key={userId} userId={userId} />}</PracticeAccess>;
}
