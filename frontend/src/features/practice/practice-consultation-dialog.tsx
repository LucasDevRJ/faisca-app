import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { fieldClasses } from '../../components/ui/field-styles';
import { addDays, formatDayHeading, formatDayMonth, nowTimeInAppZone, todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { useUnsavedDialog } from '../unsaved-changes/unsaved-changes-context';
import {
  bookPracticeConsultation, cancelPracticeConsultation, movePracticeConsultation, type PracticeConsultation,
  type PracticeFrequency, type PracticeSlot,
} from './practice-agenda-api';
import { fetchPracticePatients, PRACTICE_PATIENTS_PATH, practiceKey, practicePatientHref } from './practice-api';
import {
  chargeStatusLabel, fetchPracticeFinance, formatCents, paymentMethodLabel, type PracticeFinanceEntry,
} from './practice-finance-api';
import { NOTES_HASH } from './practice-notes-link';

function consultationError(error: unknown) {
  const parsed = getApiError(error);
  return parsed.code === 'PRACTICE_CONSULTATION_CHANGED'
    ? 'O horário foi atualizado. Feche esta janela e abra a consulta de novo.'
    : parsed.message;
}

export function ConsultationForm({ userId, date, existing, onClose, onSaved }: {
  userId: string;
  date: string;
  existing?: PracticeConsultation;
  onClose: () => void;
  onSaved: (date: string, label: string) => void;
}) {
  const [patientId, setPatientId] = useState('');
  const [frequency, setFrequency] = useState<PracticeFrequency | ''>('');
  const [chosenDay, setChosenDay] = useState(existing ? todayInAppZone(new Date(existing.startsAt)) : date);
  const [time, setTime] = useState(existing ? nowTimeInAppZone(new Date(existing.startsAt)) : '');
  const [duration, setDuration] = useState(String(existing ? (Date.parse(existing.endsAt) - Date.parse(existing.startsAt)) / 60_000 : 50));
  const [until, setUntil] = useState('');
  const today = todayInAppZone();
  const lastDay = addDays(today, 365);
  const client = useQueryClient();
  const patients = useQuery({
    queryKey: [...practiceKey(userId), 'patients'],
    queryFn: ({ signal }) => fetchPracticePatients(signal),
    enabled: !existing,
    gcTime: 0,
    retry: false,
  });
  const selected = patients.data?.find(({ id }) => id === patientId);
  const save = useMutation({
    mutationFn: async ({ slot, until }: { slot: PracticeSlot; until: string }) => {
      if (existing) {
        await movePracticeConsultation(existing, slot);
        return 'Consulta remarcada.';
      }
      const count = await bookPracticeConsultation({
        ...slot,
        practicePatientId: patientId,
        ...(frequency ? { recurrence: { frequency, until } } : {}),
      });
      return count === 1 ? 'Consulta salva.' : 'Consultas salvas.';
    },
    onSettled: () => client.invalidateQueries({ queryKey: practiceKey(userId) }),
  });
  const dialog = useUnsavedDialog([patientId, frequency, chosenDay, time, duration, until], onClose);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slot = { date: chosenDay, time, duration: Number(duration) };
    save.mutate({ slot, until }, { onSuccess: (label) => onSaved(slot.date, label) });
  }

  return (
    <Dialog title={existing ? 'Remarcar consulta' : 'Nova consulta'} {...dialog}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {!existing && (
          <label className="flex flex-col gap-1.5 font-medium">
            Ficha do paciente
            <select className={`min-h-11 ${fieldClasses}`} value={patientId} onChange={(event) => setPatientId(event.target.value)}
              required disabled={!patients.isSuccess || patients.data.length === 0}>
              <option value="">Selecione uma ficha</option>
              {patients.data?.map(({ id, name, linkStatus }) => (
                <option key={id} value={id}>{name} · {linkStatus === 'ACTIVE' ? 'com vínculo' : 'sem vínculo ativo'}</option>
              ))}
            </select>
          </label>
        )}
        {!existing && patients.isPending && <p role="status" className="text-muted">Carregando fichas…</p>}
        {!existing && patients.isError && <Alert tone="attention">{getApiError(patients.error).message}</Alert>}
        {!existing && patients.data?.length === 0 && (
          <Link to={PRACTICE_PATIENTS_PATH} className="inline-flex min-h-11 items-center self-start text-primary-text underline">Crie uma ficha para marcar a consulta</Link>
        )}
        <div className="grid min-w-0 grid-cols-2 gap-3">
          <label className="flex min-w-0 flex-col gap-1.5 font-medium">
            Data
            <input name="date" type="date" value={chosenDay} min={today} max={lastDay}
              onChange={(event) => setChosenDay(event.target.value)} required className={`min-h-11 ${fieldClasses} min-w-0`} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 font-medium">
            Hora de início
            <input name="time" type="time" required className={`min-h-11 ${fieldClasses} min-w-0`}
              value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 font-medium">
            Duração em minutos
            <input name="duration" type="number" required min={15} max={180} className={`min-h-11 ${fieldClasses} min-w-0`}
              value={duration} onChange={(event) => setDuration(event.target.value)} />
          </label>
          {!existing && (
            <label className="flex min-w-0 flex-col gap-1.5 font-medium">
              Repetição
              <select className={`min-h-11 ${fieldClasses} min-w-0`} value={frequency}
                onChange={(event) => setFrequency(event.target.value as PracticeFrequency | '')}>
                <option value="">Uma vez</option><option value="SEMANAL">Semanal</option><option value="QUINZENAL">Quinzenal</option>
              </select>
            </label>
          )}
          {frequency && (
            <label className="col-span-2 flex flex-col gap-1.5 font-medium">
              Última data
              <input name="until" type="date" min={chosenDay} max={lastDay} required className={`min-h-11 ${fieldClasses}`}
                value={until} onChange={(event) => setUntil(event.target.value)} />
            </label>
          )}
        </div>
        {selected && <p className="text-muted">{selected.linkStatus === 'ACTIVE'
          ? (frequency ? 'O paciente recebe um convite por consulta.' : 'O paciente recebe um convite para aceitar o horário.')
          : 'O horário fica só na agenda do Consultório.'}</p>}
        {existing && existing.status !== 'PRIVATE' && <p className="text-muted">Com o vínculo original ativo, o novo horário pede outro aceite.</p>}
        {save.error && <Alert tone="attention">{consultationError(save.error)}</Alert>}
        <DialogFooter>
          <Button variant="secondary" onClick={dialog.onClose}>Cancelar</Button>
          <Button type="submit" disabled={save.isPending || (!existing && !patientId)
            || (save.isError && getApiError(save.error).code === 'PRACTICE_CONSULTATION_CHANGED')}>
            {save.isPending ? 'Salvando…' : existing ? 'Salvar novo horário' : 'Salvar consulta'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

// Situação do pagamento de uma consulta que já começou (#495). Vem da rota do Financeiro, que só
// devolve as consultas da dona da sessão (DEC-177); a agenda não traz esse dado.
// O role="status" fica sempre montado e só troca o texto, para o leitor de tela anunciar o resultado.
function ConsultationPayment({ entry, loading, failed }: {
  entry?: PracticeFinanceEntry;
  loading: boolean;
  failed: boolean;
}) {
  const titleId = useId();
  if (!loading && !failed && !entry) return null;
  let text = '';
  if (loading) text = 'Carregando o pagamento…';
  else if (entry) {
    const amount = entry.amountCents === null ? 'sem valor definido' : formatCents(entry.amountCents);
    if (entry.status === 'WAIVED') text = chargeStatusLabel.WAIVED;
    else if (entry.status === 'PAID') {
      text = `${chargeStatusLabel.PAID} · ${amount}`;
      if (entry.paidOn && entry.method) text += ` em ${formatDayMonth(entry.paidOn)} · ${paymentMethodLabel[entry.method]}`;
    } else text = `${chargeStatusLabel.PENDING} · ${amount}`;
  }
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-1 border-t border-border pt-3">
      <h3 id={titleId} className="text-sm font-semibold">Pagamento</h3>
      <p role="status" className={`[overflow-wrap:anywhere] empty:hidden ${entry?.status === 'PAID' ? 'text-primary-text' : 'text-muted'}`}>
        {text}
      </p>
      {failed && <Alert tone="attention">Não foi possível carregar o pagamento agora. Ele continua em Consultório → Financeiro.</Alert>}
    </section>
  );
}

const noteSummary = {
  NONE: { text: 'Ainda sem registro.', action: 'Escrever registro' },
  DRAFT: { text: 'Em rascunho.', action: 'Continuar registro' },
  FINAL: { text: 'Finalizado.', action: 'Ver registro' },
};

// Leva à ficha, onde a senha abre os registros (DEC-196). A Agenda não mostra o texto deles.
function ConsultationNote({ item, status, patientId, userId }: {
  item: PracticeConsultation;
  status: NonNullable<PracticeConsultation['noteStatus']>;
  patientId?: string;
  userId: string;
}) {
  const titleId = useId();
  const { text, action } = noteSummary[status];
  // A ficha arquivada ainda não abre: sem isto, o link levaria a uma recusa da API.
  const patients = useQuery({
    queryKey: [...practiceKey(userId), 'patients'],
    queryFn: ({ signal }) => fetchPracticePatients(signal),
    retry: false,
  });
  const archived = !!patients.data && !!patientId && !patients.data.some(({ id }) => id === patientId);
  return (
    <section aria-labelledby={titleId} className="flex flex-col items-start gap-1 border-t border-border pt-3">
      <h3 id={titleId} className="text-sm font-semibold">Registro da sessão</h3>
      <p className="text-muted">{text}{archived && ' A ficha está arquivada.'}</p>
      {patientId && !patients.isPending && !archived && (
        <Link to={practicePatientHref(patientId) + NOTES_HASH}
          state={status === 'NONE' ? { noteFor: { id: item.id, startsAt: item.startsAt } } : undefined}
          className="inline-flex min-h-11 items-center text-primary-text underline underline-offset-4">{action}</Link>
      )}
    </section>
  );
}

export function ConsultationDetails({ userId, item, status, onEdit, onClose, onCancelled, onCharge }: {
  userId: string;
  item: PracticeConsultation;
  status: string;
  onEdit: () => void;
  onClose: () => void;
  onCancelled: () => void;
  onCharge: (entry: PracticeFinanceEntry) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [openedAt] = useState(Date.now);
  const client = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => cancelPracticeConsultation(item),
    onSettled: () => client.invalidateQueries({ queryKey: practiceKey(userId) }),
  });
  const startsAt = new Date(item.startsAt);
  const future = +startsAt > openedAt;
  const month = todayInAppZone(startsAt).slice(0, 7);
  const finance = useQuery({
    queryKey: [...practiceKey(userId), 'finance', month, undefined],
    queryFn: ({ signal }) => fetchPracticeFinance(month, undefined, signal),
    enabled: !future,
    retry: false,
  });
  const entry = finance.data?.entries.find(({ consultationId }) => consultationId === item.id);
  return (
    <Dialog title={confirm ? 'Desmarcar consulta' : item.name} onClose={onClose}>
      <p className="first-letter:uppercase">{formatDayHeading(todayInAppZone(startsAt))} · {nowTimeInAppZone(startsAt)}–{nowTimeInAppZone(new Date(item.endsAt))}</p>
      {confirm ? <p className="text-muted">O horário sairá da agenda do Consultório. Com vínculo ativo, o convite associado também será desmarcado.</p>
        : <p className="text-muted">{status}{item.frequency ? ` · ${item.frequency === 'SEMANAL' ? 'Semanal' : 'Quinzenal'}` : ''}</p>}
      {!confirm && !future && <ConsultationPayment entry={entry} loading={finance.isPending} failed={finance.isError} />}
      {!confirm && !future && item.noteStatus && <ConsultationNote item={item} status={item.noteStatus} patientId={entry?.practicePatientId} userId={userId} />}
      {cancel.error && <Alert tone="attention">{consultationError(cancel.error)}</Alert>}
      <DialogFooter>
        {confirm ? (
          <>
            <Button variant="secondary" disabled={cancel.isPending} onClick={() => setConfirm(false)}>Voltar</Button>
            <Button disabled={cancel.isPending || (cancel.isError && getApiError(cancel.error).code === 'PRACTICE_CONSULTATION_CHANGED')}
              onClick={() => cancel.mutate(undefined, { onSuccess: onCancelled })}>Confirmar desmarcação</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>Fechar</Button>
            {future && <Button variant="ghost" onClick={() => setConfirm(true)}>Desmarcar</Button>}
            {future && <Button onClick={onEdit}>Remarcar</Button>}
            {entry && <Button variant={entry.status === 'PENDING' ? 'primary' : 'secondary'} onClick={() => onCharge(entry)}>
              {entry.status === 'PENDING' ? 'Registrar pagamento' : 'Alterar pagamento'}
            </Button>}
          </>
        )}
      </DialogFooter>
    </Dialog>
  );
}
