import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { ListLoading } from '../components/ui/list-loading';
import { formatDayMonth, formatShortDay, nowTimeInAppZone, todayInAppZone } from '../features/activities/week';
import { getApiError } from '../features/auth/auth-api';
import { PracticeAccess } from '../features/practice/practice-access';
import { useAccessibility } from '../features/profile/use-profile';
import { practiceKey } from '../features/practice/practice-api';
import { ChargeDialog } from '../features/practice/practice-charge-dialog';
import { downloadFinanceCsv, downloadYearCsv } from '../features/practice/practice-finance-csv';
import {
  chargeStatusLabel, fetchPracticeFinance, fetchPracticeFinanceYear, FIRST_FINANCE_YEAR, formatCents, formatMonth,
  paymentMethodLabel, PRACTICE_FINANCE_PATH, shiftMonth, type PracticeFinanceEntry,
} from '../features/practice/practice-finance-api';

type Filter = 'ALL' | 'PENDING' | 'PAID';
const filters: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'Todas' },
  { value: 'PENDING', label: 'A receber' },
  { value: 'PAID', label: 'Pagas' },
];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function SummaryCard({ title, value, detail }: { title: string; value: string; detail?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-surface p-4 shadow-soft">
      <dt className="text-sm text-muted">{title}</dt>
      <dd className="text-2xl font-bold tabular-nums [overflow-wrap:anywhere]">{value}</dd>
      {detail && <dd className="text-sm text-muted">{detail}</dd>}
    </div>
  );
}

function EntryRow({ entry, onOpen }: { entry: PracticeFinanceEntry; onOpen: (button: HTMLButtonElement) => void }) {
  const start = new Date(entry.startsAt);
  const amount = entry.amountCents === null ? 'Sem valor definido' : formatCents(entry.amountCents);
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm tabular-nums text-muted first-letter:uppercase">
          {formatShortDay(todayInAppZone(start))} · {nowTimeInAppZone(start)}
        </span>
        <span className="font-semibold [overflow-wrap:anywhere]">{entry.name}</span>
        <span className={`text-sm ${entry.status === 'PAID' ? 'text-primary-text' : 'text-muted'}`}>
          {chargeStatusLabel[entry.status]}
          {entry.status === 'PAID' && entry.paidOn && entry.method
            && ` em ${formatDayMonth(entry.paidOn)} · ${paymentMethodLabel[entry.method]}`}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {entry.status !== 'WAIVED' && <span className="font-semibold tabular-nums">{amount}</span>}
        <Button variant={entry.status === 'PENDING' ? 'primary' : 'secondary'}
          aria-label={`${entry.status === 'PENDING' ? 'Registrar pagamento' : 'Alterar pagamento'} de ${entry.name}, ${formatShortDay(todayInAppZone(start))}`}
          onClick={(event) => onOpen(event.currentTarget)}>
          {entry.status === 'PENDING' ? 'Registrar pagamento' : 'Alterar'}
        </Button>
      </div>
    </li>
  );
}

// Resumo do ano (DEC-178): o que foi recebido em cada mês, pela data do pagamento.
const monthOnly = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long' });

function YearView({ userId }: { userId: string }) {
  const currentYear = Number(todayInAppZone().slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const client = useQueryClient();
  const summary = useQuery({
    queryKey: [...practiceKey(userId), 'finance-year', year],
    queryFn: ({ signal }) => fetchPracticeFinanceYear(year, signal),
    retry: false,
    gcTime: 0,
  });
  const denied = summary.isError && getApiError(summary.error).status === 403;
  useEffect(() => {
    if (denied) void client.invalidateQueries({ queryKey: [...practiceKey(userId), 'notice'] });
  }, [denied, client, userId]);

  const data = summary.data;
  const highest = Math.max(1, ...(data?.months.map((item) => item.receivedCents) ?? []));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" className="min-w-11 px-0" aria-label="Ano anterior" disabled={year <= FIRST_FINANCE_YEAR}
            onClick={() => setYear(year - 1)}>‹</Button>
          <Button variant="secondary" className="min-w-11 px-0" aria-label="Próximo ano" disabled={year >= currentYear}
            onClick={() => setYear(year + 1)}>›</Button>
          <p className="font-semibold tabular-nums" aria-live="polite">{year}</p>
        </div>
        <Button variant="secondary" disabled={!data?.payments.length}
          onClick={() => { if (data) downloadYearCsv(data.year, data.payments); }}>Baixar planilha do ano</Button>
      </div>
      {summary.isPending && <ListLoading />}
      {summary.isError && <Alert tone="attention">{getApiError(summary.error).message}</Alert>}
      {data && (
        <>
          <dl className="grid gap-3">
            <SummaryCard title={`Recebido em ${data.year}`} value={formatCents(data.totalCents)}
              detail={`${plural(data.paidCount, 'pagamento', 'pagamentos')} · somados pela data do pagamento`} />
          </dl>
          {data.paidCount === 0 ? (
            <EmptyState>Nenhum pagamento registrado em {data.year}.</EmptyState>
          ) : (
            <ul className="flex flex-col rounded-lg border border-border bg-surface px-4 py-2 shadow-soft" aria-label={`Recebido por mês em ${data.year}`}>
              {data.months.map((item) => (
                <li key={item.month}
                  className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-3 border-t border-border py-2 first:border-t-0 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
                  <span className="first-letter:uppercase">{monthOnly.format(new Date(`${item.month}-01T12:00:00Z`))}</span>
                  {/* A barra só repete o valor ao lado, para quem vê. */}
                  <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-primary/15">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${(item.receivedCents / highest) * 100}%` }} />
                  </span>
                  <span className={`text-right tabular-nums ${item.receivedCents ? 'font-semibold' : 'text-muted'}`}>
                    {formatCents(item.receivedCents)}
                    <span className="sr-only">, {plural(item.paidCount, 'pagamento', 'pagamentos')}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted">
            Só soma o que você registrou como pago, pela data do pagamento. Na visão Mês, as consultas contam pela
            data da consulta, por isso os totais podem ser diferentes. Não calcula imposto nem emite recibo.
          </p>
        </>
      )}
    </>
  );
}

function PracticeFinanceView({ userId }: { userId: string }) {
  const [params, setParams] = useSearchParams();
  const fichaId = params.get('ficha') ?? undefined;
  // A visão Ano soma todas as fichas; com uma ficha escolhida, só o mês.
  const yearView = !fichaId && params.get('visao') === 'ano';

  function chooseView(year: boolean) {
    const next = new URLSearchParams(params);
    if (year) next.set('visao', 'ano');
    else next.delete('visao');
    setParams(next);
  }

  return (
    <>
      {!fichaId && (
        <div role="group" aria-label="Visão" className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant={yearView ? 'secondary' : 'primary'} aria-pressed={!yearView} onClick={() => chooseView(false)}>Mês</Button>
          <Button variant={yearView ? 'primary' : 'secondary'} aria-pressed={yearView} onClick={() => chooseView(true)}>Ano</Button>
        </div>
      )}
      {yearView ? <YearView userId={userId} /> : <MonthView userId={userId} fichaId={fichaId} />}
    </>
  );
}

function MonthView({ userId, fichaId }: { userId: string; fichaId: string | undefined }) {
  const [month, setMonth] = useState(() => todayInAppZone().slice(0, 7));
  const [filter, setFilter] = useState<Filter>('ALL');
  const [editing, setEditing] = useState<PracticeFinanceEntry>();
  const [feedback, setFeedback] = useState('');
  const trigger = useRef<HTMLButtonElement | null>(null);
  const filterGroup = useRef<HTMLDivElement>(null);
  const { noTimePressure } = useAccessibility();
  const client = useQueryClient();
  const finance = useQuery({
    queryKey: [...practiceKey(userId), 'finance', month, fichaId],
    queryFn: ({ signal }) => fetchPracticeFinance(month, fichaId, signal),
    retry: false,
    gcTime: 0,
  });
  const denied = finance.isError && getApiError(finance.error).status === 403;
  useEffect(() => {
    if (denied && !fichaId) void client.invalidateQueries({ queryKey: [...practiceKey(userId), 'notice'] });
  }, [denied, fichaId, client, userId]);

  function close(label?: string) {
    setEditing(undefined);
    if (label) setFeedback(label);
    // A linha pode sair da lista filtrada depois de salvar: o foco vai para o filtro ativo.
    requestAnimationFrame(() => (trigger.current?.isConnected
      ? trigger.current
      : filterGroup.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]'))?.focus());
  }

  const data = finance.data;
  const visible = (data?.entries ?? []).filter((entry) => filter === 'ALL' || entry.status === filter);
  const fichaName = data?.entries[0]?.name;
  const isCurrentMonth = month === todayInAppZone().slice(0, 7);

  return (
    <>
      {fichaId && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="[overflow-wrap:anywhere]">Mostrando só {fichaName ? <strong>{fichaName}</strong> : 'uma ficha'}.</span>
          <Link to={PRACTICE_FINANCE_PATH} className="inline-flex min-h-11 items-center text-primary-text underline underline-offset-4">Ver todas as fichas</Link>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" className="min-w-11 px-0" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))}>‹</Button>
          <Button variant="secondary" className="min-w-11 px-0" aria-label="Próximo mês" disabled={isCurrentMonth}
            onClick={() => setMonth(shiftMonth(month, 1))}>›</Button>
          <p className="font-semibold first-letter:uppercase" aria-live="polite">{formatMonth(month)}</p>
        </div>
        <Button variant="secondary" disabled={!data?.entries.length}
          onClick={() => { if (data) downloadFinanceCsv(month, data.entries); }}>Baixar planilha</Button>
      </div>
      {finance.isPending && <ListLoading />}
      {finance.isError && <Alert tone="attention">{getApiError(finance.error).message}</Alert>}
      {data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <SummaryCard title="Recebido no mês" value={formatCents(data.summary.receivedCents)}
              detail={plural(data.summary.paidCount, 'consulta paga', 'consultas pagas')} />
            <SummaryCard title="A receber no mês" value={formatCents(data.summary.pendingCents)}
              detail={data.summary.pendingWithoutAmount
                ? `${plural(data.summary.pendingWithoutAmount, 'consulta', 'consultas')} sem valor definido`
                : plural(data.summary.pendingCount, 'consulta', 'consultas')} />
            <SummaryCard title="Sem cobrança" value={String(data.summary.waivedCount)}
              detail={data.summary.waivedCount === 1 ? 'consulta' : 'consultas'} />
          </dl>
          {data.openBalance.count > 0 && (
            <Alert>
              Somando todos os meses, {formatCents(data.openBalance.cents)} a receber
              em {plural(data.openBalance.count, 'consulta', 'consultas')}
              {data.openBalance.withoutAmount > 0 && ` (${data.openBalance.withoutAmount} sem valor definido)`}.
              {/* Sem pressão de tempo esconde distâncias em dias (SPEC). */}
              {data.openBalance.overdueCount > 0 && !noTimePressure
                && ` ${data.openBalance.overdueCount === 1 ? 'Uma delas está' : `${data.openBalance.overdueCount} delas estão`} a receber há mais de 30 dias.`}
            </Alert>
          )}
          <div ref={filterGroup} role="group" aria-label="Filtrar consultas" className="flex flex-wrap gap-2">
            {filters.map(({ value, label }) => (
              <Button key={value} variant={filter === value ? 'primary' : 'secondary'} aria-pressed={filter === value}
                onClick={() => setFilter(value)}>{label}</Button>
            ))}
          </div>
          {visible.length === 0 ? (
            <EmptyState>
              {data.entries.length === 0
                ? 'Nenhuma consulta realizada neste mês. As consultas da agenda aparecem aqui depois do horário.'
                : 'Nenhuma consulta com esta situação neste mês.'}
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-2" aria-label={`Consultas de ${formatMonth(month)}`}>
              {visible.map((entry) => <EntryRow key={entry.consultationId} entry={entry} onOpen={(button) => {
                trigger.current = button;
                setFeedback('');
                setEditing(entry);
              }} />)}
            </ul>
          )}
        </>
      )}
      <p role="status" className="text-sm text-primary-text empty:sr-only">{feedback}</p>
      {editing && <ChargeDialog entry={editing} userId={userId} onClose={() => close()} onSaved={close} />}
    </>
  );
}

export function PracticeFinancePage() {
  return <PracticeAccess title="Financeiro">{(userId) => <PracticeFinanceView key={userId} userId={userId} />}</PracticeAccess>;
}
