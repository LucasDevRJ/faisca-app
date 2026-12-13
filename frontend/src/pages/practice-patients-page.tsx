import { useEffect, useRef, useState } from 'react';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { buttonClasses } from '../components/ui/button-styles';
import { getApiError } from '../features/auth/auth-api';
import { useSession } from '../features/auth/use-session';
import {
  acceptPracticeNotice, fetchPracticePatient, fetchPracticePatients, PRACTICE_PATIENTS_PATH, practiceKey,
  practicePatientHref, type PracticeNotice,
} from '../features/practice/practice-api';
import { PracticePatientForm } from '../features/practice/practice-patient-form';
import { PracticePatientDetails } from '../features/practice/practice-patient-details';
import { needsPracticeTwoFactor, usePracticeNotice } from '../features/practice/use-practice';

const LINK_STATUS = { ACTIVE: 'Vínculo ativo', UNLINKED: 'Sem vínculo', ENDED: 'Vínculo encerrado' } as const;
const linkClass = 'inline-flex min-h-11 items-center self-start text-primary-text underline underline-offset-4';

function PracticePrivacy({ notice, userId }: { notice: PracticeNotice; userId: string }) {
  const client = useQueryClient();
  const accept = useMutation({
    mutationFn: () => acceptPracticeNotice(notice.version),
    onSettled: () => client.invalidateQueries({ queryKey: practiceKey(userId) }),
  });

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
      <h2 className="text-2xl font-semibold">{notice.title}</h2>
      <p className="text-sm text-muted">Versão {notice.version}</p>
      {notice.sections.map(({ heading, text }) => (
        <div key={heading} className="flex flex-col gap-1">
          <h3 className="font-semibold">{heading}</h3>
          <p>{text}</p>
        </div>
      ))}
      {accept.isError && <Alert tone="attention">{getApiError(accept.error).message}</Alert>}
      <Button className="self-start" disabled={accept.isPending} onClick={() => accept.mutate()}>
        {accept.isPending ? 'Salvando…' : 'Aceitar e abrir o Consultório'}
      </Button>
    </section>
  );
}

function PracticeWorkspace({ userId }: { userId: string }) {
  const { id } = useParams<'id'>();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [creating, setCreating] = useState(false);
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
    if (!id && backToList.current) {
      backToList.current = false;
      newButton.current?.focus();
    }
  }, [id]);

  function saved(patientId: string) {
    setCreating(false);
    setFeedback('Ficha salva.');
    navigate(practicePatientHref(patientId));
  }

  function archived() {
    setFeedback('Ficha arquivada.');
    if (id) {
      backToList.current = true;
      navigate(PRACTICE_PATIENTS_PATH);
    } else {
      requestAnimationFrame(() => newButton.current?.focus());
    }
  }

  const listHiddenOnMobile = id || creating ? 'hidden sm:block' : '';
  const detailHiddenOnMobile = !id && !creating ? 'hidden sm:block' : '';

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {id && <Link to={PRACTICE_PATIENTS_PATH} className={`${linkClass} sm:hidden`} onClick={() => { setCreating(false); backToList.current = true; }}>‹ Todas as fichas</Link>}
        {!creating && <Button ref={newButton} className="ml-auto" onClick={() => { setFeedback(''); setCreating(true); }}>Nova ficha</Button>}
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
                    onClick={() => { setCreating(false); setFeedback(''); }}>
                    <span className="font-semibold [overflow-wrap:anywhere]">{patient.name}</span>
                    <span className="text-sm text-muted">{LINK_STATUS[patient.linkStatus]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className={`min-w-0 ${detailHiddenOnMobile}`}>
            {creating ? <PracticePatientForm userId={userId}
              onCancel={() => { setCreating(false); requestAnimationFrame(() => newButton.current?.focus()); }} onSaved={saved} />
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
  const { data: user } = useSession();
  const notice = usePracticeNotice();

  return (
    <>
      <Link to="/pacientes" className={linkClass}>‹ Meus pacientes</Link>
      <header>
        <p className="font-medium text-primary-text">Consultório</p>
        <h1 className="text-4xl font-bold">Pacientes</h1>
      </header>
      {(notice.isPending || (notice.isSuccess && !notice.isFetchedAfterMount)) &&
        <p role="status" className="text-muted">Carregando Consultório…</p>}
      {notice.isError && (
        <div className="flex flex-col items-start gap-3">
          <Alert tone="attention">{getApiError(notice.error).message}</Alert>
          {needsPracticeTwoFactor(notice.error)
            ? <Link to="/conta#two-factor-title" className={buttonClasses('secondary')}>Abrir segurança da conta</Link>
            : getApiError(notice.error).status !== 403
              && <Button variant="secondary" onClick={() => { void notice.refetch(); }}>Tentar de novo</Button>}
        </div>
      )}
      {user && notice.isSuccess && notice.isFetchedAfterMount && (notice.data.accepted
        ? <PracticeWorkspace key={user.id} userId={user.id} />
        : <PracticePrivacy notice={notice.data} userId={user.id} />)}
    </>
  );
}
