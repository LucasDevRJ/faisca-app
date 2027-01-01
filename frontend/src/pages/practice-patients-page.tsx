import { useEffect, useRef, useState } from 'react';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { fieldClasses } from '../components/ui/field-styles';
import { ListLoading } from '../components/ui/list-loading';
import { getApiError } from '../features/auth/auth-api';
import { useSession } from '../features/auth/use-session';
import {
  fetchPracticePatient, fetchPracticePatients, PRACTICE_PATIENTS_PATH, practiceKey, practicePatientHref,
} from '../features/practice/practice-api';
import { forgetWhenRefused, isPassingFailure } from '../features/practice/use-practice';
import { PracticeAccess } from '../features/practice/practice-access';
import { PracticeNotesOnly } from '../features/practice/practice-notes-only';
import { PracticePatientForm } from '../features/practice/practice-patient-form';
import { PracticePatientDetails } from '../features/practice/practice-patient-details';
import { LINK_STATUS_LABEL, linkBadgeClasses, patientInitials } from '../features/practice/practice-patient-ui';
import { useConfirmLeave, useNavigateWithoutAsking } from '../features/unsaved-changes/unsaved-changes-context';

type Filter = 'ALL' | 'ACTIVE' | 'UNLINKED' | 'ARCHIVED';
const filters: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'Todas' },
  { value: 'ACTIVE', label: 'Com vínculo' },
  { value: 'UNLINKED', label: 'Sem vínculo' },
  { value: 'ARCHIVED', label: 'Arquivadas' },
];
const linkClass = 'inline-flex min-h-11 items-center self-start text-primary-text underline underline-offset-4';

function SummaryCard({ title, value, highlight, className = '' }: {
  title: string;
  value: number;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-surface p-4 shadow-soft ${className}`}>
      <dt className="text-sm text-muted">{title}</dt>
      <dd className={`text-2xl font-bold tabular-nums ${highlight ? 'text-primary-text' : ''}`}>{value}</dd>
    </div>
  );
}

function PracticeWorkspace({ userId }: { userId: string }) {
  const { id } = useParams<'id'>();
  const { pathname } = useLocation();
  const navigate = useNavigateWithoutAsking();
  const confirmLeave = useConfirmLeave();
  const client = useQueryClient();
  // A ficha nova vale para o endereço em que foi aberta: ir a outra ficha a fecha, mas só depois da
  // pergunta de sair sem salvar (DEC-191).
  const [creatingAt, setCreatingAt] = useState<string>();
  if (creatingAt && creatingAt !== pathname) setCreatingAt(undefined);
  const creating = creatingAt === pathname;
  const stopCreating = () => setCreatingAt(undefined);
  const [feedback, setFeedback] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const newButton = useRef<HTMLButtonElement>(null);
  const backToList = useRef(false);
  const patientsKey = [...practiceKey(userId), 'patients'];
  const patients = useQuery({
    queryKey: patientsKey,
    queryFn: ({ signal }) => forgetWhenRefused(client, patientsKey, fetchPracticePatients(signal)),
    retry: false,
    gcTime: 0,
  });
  // Uma falha passageira na atualização não fecha a ficha aberta, que pode ter algo por salvar.
  const listFailed = patients.isError && !(patients.data && isPassingFailure(patients.error));
  const allPatients = patients.data ?? [];
  const activeCount = allPatients.filter((p) => p.linkStatus === 'ACTIVE').length;
  const unlinkedCount = allPatients.length - activeCount;
  const query = search.trim().toLocaleLowerCase('pt-BR');
  // As arquivadas (DEC-201) vêm só quando ela pede.
  const showArchived = filter === 'ARCHIVED';
  const archivedKey = [...patientsKey, 'archived'];
  const archivedPatients = useQuery({
    queryKey: archivedKey,
    queryFn: showArchived ? ({ signal }) => forgetWhenRefused(client, archivedKey, fetchPracticePatients(signal, true)) : skipToken,
    retry: false,
    gcTime: 0,
  });
  const listed = showArchived ? archivedPatients.data ?? [] : allPatients;
  const visiblePatients = listed.filter((patient) => {
    const matchesFilter = filter === 'ALL' || showArchived
      || (filter === 'ACTIVE' && patient.linkStatus === 'ACTIVE')
      || (filter === 'UNLINKED' && patient.linkStatus !== 'ACTIVE');
    const matchesSearch = !query || patient.name.toLocaleLowerCase('pt-BR').includes(query);
    return matchesFilter && matchesSearch;
  });
  const selectedId = id ?? visiblePatients[0]?.id;
  const patientKey = [...practiceKey(userId), 'patient', selectedId];
  const selected = useQuery({
    queryKey: patientKey,
    queryFn: selectedId && !creating && !listFailed
      ? ({ signal }) => forgetWhenRefused(client, patientKey, fetchPracticePatient(selectedId, signal)) : skipToken,
    retry: false,
    gcTime: 0,
    refetchInterval: 30_000,
  });
  const patientFailed = selected.isError && !(selected.data && isPassingFailure(selected.error));
  const denied = (patients.isError && getApiError(patients.error).status === 403)
    || (selected.isError && getApiError(selected.error).status === 403);

  useEffect(() => {
    if (denied) void client.invalidateQueries({ queryKey: [...practiceKey(userId), 'notice'] });
  }, [denied, client, userId]);
  useEffect(() => {
    if (!id && backToList.current && !patients.isFetching) {
      backToList.current = false;
      newButton.current?.focus();
    }
  }, [feedback, id, patients.isFetching]);

  function saved(patientId: string) {
    stopCreating();
    setSearch('');
    setFilter('ALL');
    setFeedback('Ficha salva.');
    navigate(practicePatientHref(patientId));
  }

  function archived() {
    backToList.current = true;
    setFeedback('Ficha arquivada.');
    if (id) navigate(PRACTICE_PATIENTS_PATH);
  }

  const listHiddenOnMobile = id || creating ? 'hidden sm:block' : '';
  const detailHiddenOnMobile = !id && !creating ? 'hidden sm:block' : '';
  const summaryHiddenOnMobile = id || creating ? 'hidden sm:grid' : 'grid';

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {id && <Link to={PRACTICE_PATIENTS_PATH} className={`${linkClass} sm:hidden`} onClick={() => { backToList.current = true; }}>‹ Todas as fichas</Link>}
        {!creating && <Button ref={newButton} className="ml-auto" onClick={() => confirmLeave(() => { setFeedback(''); setCreatingAt(pathname); })}>Nova ficha</Button>}
      </div>
      {patients.isPending && <ListLoading />}
      {listFailed ? (
        <div className="flex flex-col items-start gap-2">
          <Alert tone="attention">{getApiError(patients.error).message}</Alert>
          <Button variant="secondary" onClick={() => { void client.invalidateQueries({ queryKey: practiceKey(userId) }); }}>
            Tentar de novo
          </Button>
        </div>
      ) : patients.data && (
        <>
          <dl className={`${summaryHiddenOnMobile} grid-cols-2 gap-3 sm:grid-cols-3`} aria-label="Resumo das fichas">
            <SummaryCard title="Fichas ativas" value={allPatients.length} />
            <SummaryCard title="Com vínculo no Faísca" value={activeCount} highlight={activeCount > 0} />
            <SummaryCard title="Só no Consultório" value={unlinkedCount} className="col-span-2 sm:col-span-1" />
          </dl>
          <div className={`flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center ${listHiddenOnMobile}`}>
            <label htmlFor="practice-patient-search" className="sr-only">Buscar ficha por nome ou apelido</label>
            <input
              id="practice-patient-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nome ou apelido"
              className={`min-h-11 sm:min-w-48 sm:flex-1 ${fieldClasses}`}
            />
            <div role="group" aria-label="Filtrar fichas" className="flex flex-wrap gap-2">
              {filters.map(({ value, label }) => (
                <Button
                  key={value}
                  variant={filter === value ? 'primary' : 'secondary'}
                  aria-pressed={filter === value}
                  className="px-3 text-sm"
                  onClick={() => setFilter(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid min-w-0 items-start gap-4 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,2.4fr)]">
            <nav aria-label={showArchived ? 'Fichas arquivadas' : 'Fichas ativas'} className={`flex flex-col gap-2 rounded-lg border border-border bg-surface p-2.5 shadow-soft ${listHiddenOnMobile}`}>
              {showArchived && archivedPatients.isPending ? <ListLoading /> : showArchived && !archivedPatients.data ? (
                <div className="flex flex-col items-start gap-2">
                  <Alert tone="attention">{getApiError(archivedPatients.error).message}</Alert>
                  <Button variant="secondary" onClick={() => { void archivedPatients.refetch(); }}>Tentar de novo</Button>
                </div>
              ) : listed.length === 0 ? (
                <EmptyState>{showArchived ? 'Nenhuma ficha arquivada.' : 'Nenhuma ficha ativa.'}</EmptyState>
              ) : visiblePatients.length === 0 ? (
                <EmptyState>Nenhuma ficha encontrada com esse filtro.</EmptyState>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {visiblePatients.map((patient) => (
                    <li key={patient.id}>
                      <Link
                        to={practicePatientHref(patient.id)}
                        aria-current={patient.id === selectedId && !creating ? 'page' : undefined}
                        className="flex min-h-11 min-w-0 items-center gap-3 rounded-md border border-transparent px-3 py-2.5 transition-colors hover:bg-bg aria-[current=page]:border-primary aria-[current=page]:bg-primary/10 motion-reduce:transition-none"
                        onClick={(event) => {
                          setFeedback('');
                          // A ficha já aberta por trás da nova: o endereço é o mesmo, e o guardião não veria a saída.
                          if (creating && patient.id === id && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
                            event.preventDefault();
                            confirmLeave(stopCreating);
                          }
                        }}
                      >
                        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary-text">
                          {patientInitials(patient.name)}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                          <span className="font-semibold [overflow-wrap:anywhere]">{patient.name}</span>
                          <span className={linkBadgeClasses(patient.linkStatus)}>{LINK_STATUS_LABEL[patient.linkStatus]}</span>
                        </span>
                        <span aria-hidden="true" className="text-lg text-muted sm:hidden">›</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </nav>
            <div className={`min-w-0 ${detailHiddenOnMobile}`}>
              {creating ? <PracticePatientForm userId={userId}
                onCancel={() => { stopCreating(); requestAnimationFrame(() => newButton.current?.focus()); }} onSaved={saved} />
                : selectedId && (selected.isPending ? <ListLoading />
                  : patientFailed ? <Alert tone="attention">{getApiError(selected.error).message}</Alert>
                    : selected.isFetchedAfterMount && selected.data
                      && <PracticePatientDetails key={selected.data.id} patient={selected.data} userId={userId}
                        focusHeading={Boolean(id)} onArchived={archived}
                        onReactivated={() => { setFeedback(''); setSearch(''); setFilter('ALL'); }} />)}
            </div>
          </div>
        </>
      )}
      <p role="status" className="text-sm text-primary-text empty:sr-only">{feedback}</p>
    </>
  );
}

export function PracticePatientsPage() {
  const { data: user } = useSession();
  if (user && !user.isPracticeInvited && user.practiceNotePatients) return <PracticeNotesOnly key={user.id} userId={user.id} />;
  return <PracticeAccess title="Pacientes">{(userId) => <PracticeWorkspace key={userId} userId={userId} />}</PracticeAccess>;
}
