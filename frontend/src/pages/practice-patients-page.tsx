import { useEffect, useRef, useState } from 'react';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { getApiError } from '../features/auth/auth-api';
import {
  fetchPracticePatient, fetchPracticePatients, PRACTICE_PATIENTS_PATH, practiceKey, practicePatientHref,
} from '../features/practice/practice-api';
import { PracticeAccess } from '../features/practice/practice-access';
import { PracticePatientForm } from '../features/practice/practice-patient-form';
import { PracticePatientDetails } from '../features/practice/practice-patient-details';
import { useConfirmLeave, useNavigateWithoutAsking } from '../features/unsaved-changes/unsaved-changes-context';

const LINK_STATUS = { ACTIVE: 'Vínculo ativo', UNLINKED: 'Sem vínculo', ENDED: 'Vínculo encerrado' } as const;
const linkClass = 'inline-flex min-h-11 items-center self-start text-primary-text underline underline-offset-4';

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
  const newButton = useRef<HTMLButtonElement>(null);
  const backToList = useRef(false);
  const patients = useQuery({
    queryKey: [...practiceKey(userId), 'patients'],
    queryFn: ({ signal }) => fetchPracticePatients(signal),
    retry: false,
    gcTime: 0,
  });
  const selectedId = id ?? patients.data?.[0]?.id;
  const selected = useQuery({
    queryKey: [...practiceKey(userId), 'patient', selectedId],
    queryFn: selectedId && !creating && !patients.isError
      ? ({ signal }) => fetchPracticePatient(selectedId, signal) : skipToken,
    retry: false,
    gcTime: 0,
    refetchInterval: 30_000,
  });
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

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {id && <Link to={PRACTICE_PATIENTS_PATH} className={`${linkClass} sm:hidden`} onClick={() => { backToList.current = true; }}>‹ Todas as fichas</Link>}
        {!creating && <Button ref={newButton} className="ml-auto" onClick={() => confirmLeave(() => { setFeedback(''); setCreatingAt(pathname); })}>Nova ficha</Button>}
      </div>
      {patients.isPending && <p role="status" className="text-muted">Carregando fichas…</p>}
      {patients.isError ? (
        <div className="flex flex-col items-start gap-2">
          <Alert tone="attention">{getApiError(patients.error).message}</Alert>
          <Button variant="secondary" onClick={() => { void client.invalidateQueries({ queryKey: practiceKey(userId) }); }}>
            Tentar de novo
          </Button>
        </div>
      ) : (
        <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(10rem,1fr)_minmax(0,2.6fr)]">
          <nav aria-label="Fichas ativas" className={`self-start rounded-lg border border-border bg-surface p-2 shadow-soft ${listHiddenOnMobile}`}>
            {patients.data?.length === 0 && <p className="p-3 text-muted">Nenhuma ficha ativa.</p>}
            <ul className="flex flex-col gap-1">
              {patients.data?.map((patient) => (
                <li key={patient.id}>
                  <Link to={practicePatientHref(patient.id)}
                    aria-current={patient.id === selectedId && !creating ? 'page' : undefined}
                    className="flex min-h-11 min-w-0 flex-col justify-center gap-0.5 rounded-md px-3 py-2 hover:bg-bg aria-[current=page]:bg-primary/10"
                    onClick={(event) => {
                      setFeedback('');
                      // A ficha já aberta por trás da nova: o endereço é o mesmo, e o guardião não veria a saída.
                      if (creating && patient.id === id && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
                        event.preventDefault();
                        confirmLeave(stopCreating);
                      }
                    }}>
                    <span className="font-semibold [overflow-wrap:anywhere]">{patient.name}</span>
                    <span className="text-sm text-muted">{LINK_STATUS[patient.linkStatus]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className={`min-w-0 ${detailHiddenOnMobile}`}>
            {creating ? <PracticePatientForm userId={userId}
              onCancel={() => { stopCreating(); requestAnimationFrame(() => newButton.current?.focus()); }} onSaved={saved} />
              : selectedId && (selected.isPending ? <p role="status" className="text-muted">Carregando ficha…</p>
                : selected.isError ? <Alert tone="attention">{getApiError(selected.error).message}</Alert>
                  : selected.isFetchedAfterMount && selected.data
                    && <PracticePatientDetails key={selected.data.id} patient={selected.data} userId={userId}
                      focusHeading={Boolean(id)} onArchived={archived} />)}
          </div>
        </div>
      )}
      <p role="status" className="text-sm text-primary-text empty:sr-only">{feedback}</p>
    </>
  );
}

export function PracticePatientsPage() {
  return <PracticeAccess title="Pacientes">{(userId) => <PracticeWorkspace key={userId} userId={userId} />}</PracticeAccess>;
}
