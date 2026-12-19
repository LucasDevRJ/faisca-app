import { useContext, useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { getApiError } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { formatShortRecordDate, recordLinkHref, recordTitlePreview, TYPE_LABEL } from '../record-links/record-links-format';
import { ReadControl, ReadSelectionCheckbox } from '../therapist/read-control';
import { readItemKey, ReadSelectionContext } from '../therapist/read-selection-context';
import type { ReadItem } from '../therapist/read-marks-api';
import { PRIORITIES_KEY, setSessionPriority, type PriorityRecord, type SessionPriorities } from './session-priorities-api';
import { useSessionPriorities } from './use-session-priorities';

export function SessionPriorityToggle({ type, id }: ReadItem) {
  const { data: user } = useSession();
  const query = useSessionPriorities({ watch: type === 'ABOUT_ME' });
  const queryClient = useQueryClient();
  const feedbackId = useId();
  const toggle = useMutation({
    mutationFn: (marked: boolean) => setSessionPriority({ type, id }, marked),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [PRIORITIES_KEY, user?.id] }),
  });
  if (!user || (!query.isSuccess && !toggle.isError)) return null;

  const marked = query.data?.records.some((record) => record.type === type && record.id === id) ?? false;
  const disabled = !query.isSuccess || toggle.isPending;
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant={marked ? 'primary' : 'secondary'}
        aria-pressed={marked}
        aria-disabled={disabled}
        aria-describedby={feedbackId}
        className="max-w-full whitespace-normal text-left aria-disabled:opacity-50"
        onClick={() => { if (!disabled) toggle.mutate(!marked); }}
      >
        Quero conversar na próxima sessão
      </Button>
      <p id={feedbackId} role="status" className="text-sm text-muted empty:sr-only">
        {marked ? 'Incluído na pauta da próxima sessão.' : ''}
      </p>
      {toggle.isError && <p role="alert" className="text-sm text-accent-text">{getApiError(toggle.error).message}</p>}
    </div>
  );
}

function source(record: PriorityRecord, patientId?: string) {
  if (record.type === 'ABOUT_ME') return patientId ? `/pacientes/${encodeURIComponent(patientId)}#patient-about-title` : '/conta#sobre-mim';
  return recordLinkHref({ ...record, type: record.type }, patientId);
}

function PriorityRecords({ records, patientId, archived = false }: {
  records: PriorityRecord[];
  patientId?: string;
  archived?: boolean;
}) {
  const selection = useContext(ReadSelectionContext);
  return (
    <ul role="list" className="flex flex-col gap-2">
      {records.map((record) => {
        const type = record.type === 'ABOUT_ME' ? 'Sobre mim' : TYPE_LABEL[record.type];
        const title = recordTitlePreview(record.title, 140) || type;
        const selectable = Boolean(patientId && !archived && record.readStatus && record.readStatus !== 'LIDO');
        const selected = selectable && selection?.selected.has(readItemKey(record));
        return (
          <li key={`${record.type}:${record.id}`} className={`flex min-w-0 flex-col gap-2 rounded-md border px-3 py-2 ${selected ? 'border-primary bg-primary/10' : 'border-border bg-surface'}`}>
            {selectable && selection && <div className="flex justify-end"><ReadSelectionCheckbox item={record} label={`${type}: ${title}`} /></div>}
            <Link to={source(record, patientId)} className="flex min-h-11 flex-col justify-center rounded-sm text-primary-text underline underline-offset-4">
              <span className="text-sm text-muted no-underline">{type} · {formatShortRecordDate(record.date)}</span>
              <span className="[overflow-wrap:anywhere]">{title}</span>
            </Link>
            {patientId && !archived && record.readStatus && <ReadControl
              patientId={patientId}
              type={record.type}
              record={{ id: record.id, readStatus: record.readStatus, readAt: record.readAt ?? null }}
              label={title}
            />}
          </li>
        );
      })}
    </ul>
  );
}

export function SessionPrioritiesPanel({ data, patientId, sessionDate }: {
  data: SessionPriorities;
  patientId?: string;
  sessionDate?: string;
}) {
  const [picked, setPicked] = useState('');
  const selection = data.history.find((item) => sessionDate ? item.date === sessionDate : item.id === picked)?.id;
  const archive = useSessionPriorities({ patientId, archive: selection ?? null, enabled: Boolean(selection), watch: Boolean(patientId) });
  const headingId = useId();
  const selectId = useId();

  if (sessionDate ? !selection : !data.records.length && !data.history.length) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-lg border border-primary/40 bg-primary/10 p-4">
      <h3 id={headingId} className="font-semibold">
        {sessionDate ? 'Pauta desta sessão' : patientId ? 'Prioridades para a próxima sessão' : 'Pauta da próxima sessão'}
      </h3>
      {!sessionDate && data.records.length > 0 && <PriorityRecords records={data.records} patientId={patientId} />}
      {!sessionDate && data.history.length > 0 && (
        <label htmlFor={selectId} className="flex flex-col gap-1 self-start text-sm font-medium">
          Pautas anteriores
          <select
            id={selectId}
            value={selection ?? ''}
            onChange={(event) => setPicked(event.target.value)}
            className="min-h-11 max-w-full rounded-md border border-field-border bg-surface px-2 text-text ring-1 ring-surface"
          >
            <option value="">Escolher uma pauta</option>
            {data.history.map(({ id, date }, index) => (
              <option key={id} value={id}>{date ? `Consulta de ${formatShortRecordDate(date)}` : `Pauta anterior ${index + 1}`}</option>
            ))}
          </select>
        </label>
      )}
      {selection && (
        archive.isPending ? <p role="status" className="text-sm text-muted">Carregando a pauta…</p>
          : archive.isError ? <p role="alert" className="text-sm text-accent-text">Não foi possível abrir esta pauta.</p>
            : <PriorityRecords records={archive.data.records} patientId={patientId} archived />
      )}
    </section>
  );
}

export function OwnSessionPriorities({ sessionDate }: { sessionDate?: string }) {
  const query = useSessionPriorities();
  return query.isSuccess ? <SessionPrioritiesPanel data={query.data} sessionDate={sessionDate} /> : null;
}
