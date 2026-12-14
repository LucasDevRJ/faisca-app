import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { fieldClasses } from '../../components/ui/field-styles';
import { addDays, formatDayHeading, nowTimeInAppZone, todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import {
  bookPracticeConsultation, cancelPracticeConsultation, movePracticeConsultation, type PracticeConsultation,
  type PracticeFrequency, type PracticeSlot,
} from './practice-agenda-api';
import { fetchPracticePatients, PRACTICE_PATIENTS_PATH, practiceKey } from './practice-api';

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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const slot = { date: chosenDay, time: String(values.get('time')), duration: Number(values.get('duration')) };
    save.mutate({ slot, until: String(values.get('until') ?? '') }, { onSuccess: (label) => onSaved(slot.date, label) });
  }

  return (
    <Dialog title={existing ? 'Remarcar consulta' : 'Nova consulta'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {!existing && (
          <label className="flex flex-col gap-1 font-medium">
            Ficha do paciente
            <select className={fieldClasses} value={patientId} onChange={(event) => setPatientId(event.target.value)}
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
          <label className="flex min-w-0 flex-col gap-1 font-medium">
            Data
            <input name="date" type="date" value={chosenDay} min={today} max={lastDay}
              onChange={(event) => setChosenDay(event.target.value)} required className={`${fieldClasses} min-w-0`} />
          </label>
          <label className="flex min-w-0 flex-col gap-1 font-medium">
            Hora de início
            <input name="time" type="time" required className={`${fieldClasses} min-w-0`}
              defaultValue={existing ? nowTimeInAppZone(new Date(existing.startsAt)) : undefined} />
          </label>
          <label className="flex min-w-0 flex-col gap-1 font-medium">
            Duração em minutos
            <input name="duration" type="number" required min={15} max={180} className={`${fieldClasses} min-w-0`}
              defaultValue={existing ? (Date.parse(existing.endsAt) - Date.parse(existing.startsAt)) / 60_000 : 50} />
          </label>
          {!existing && (
            <label className="flex min-w-0 flex-col gap-1 font-medium">
              Repetição
              <select className={`${fieldClasses} min-w-0`} value={frequency}
                onChange={(event) => setFrequency(event.target.value as PracticeFrequency | '')}>
                <option value="">Uma vez</option><option value="SEMANAL">Semanal</option><option value="QUINZENAL">Quinzenal</option>
              </select>
            </label>
          )}
          {frequency && (
            <label className="col-span-2 flex flex-col gap-1 font-medium">
              Última data
              <input name="until" type="date" min={chosenDay} max={lastDay} required className={fieldClasses} />
            </label>
          )}
        </div>
        {selected && <p className="text-muted">{selected.linkStatus === 'ACTIVE'
          ? (frequency ? 'O paciente recebe um convite por consulta.' : 'O paciente recebe um convite para aceitar o horário.')
          : 'O horário fica só na agenda do Consultório.'}</p>}
        {existing && existing.status !== 'PRIVATE' && <p className="text-muted">Com o vínculo original ativo, o novo horário pede outro aceite.</p>}
        {save.error && <Alert tone="attention">{consultationError(save.error)}</Alert>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={save.isPending || (!existing && !patientId)
            || (save.isError && getApiError(save.error).code === 'PRACTICE_CONSULTATION_CHANGED')}>
            {save.isPending ? 'Salvando…' : existing ? 'Salvar novo horário' : 'Salvar consulta'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

export function ConsultationDetails({ userId, item, status, onEdit, onClose, onCancelled }: {
  userId: string;
  item: PracticeConsultation;
  status: string;
  onEdit: () => void;
  onClose: () => void;
  onCancelled: () => void;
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
  return (
    <Dialog title={confirm ? 'Desmarcar consulta' : item.name} onClose={onClose}>
      <p className="first-letter:uppercase">{formatDayHeading(todayInAppZone(startsAt))} · {nowTimeInAppZone(startsAt)}–{nowTimeInAppZone(new Date(item.endsAt))}</p>
      {confirm ? <p className="text-muted">O horário sairá da agenda do Consultório. Com vínculo ativo, o convite associado também será desmarcado.</p>
        : <p className="text-muted">{status}{item.frequency ? ` · ${item.frequency === 'SEMANAL' ? 'Semanal' : 'Quinzenal'}` : ''}</p>}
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
          </>
        )}
      </DialogFooter>
    </Dialog>
  );
}
