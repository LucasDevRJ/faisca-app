import { useEffect, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { ListLoading } from '../../components/ui/list-loading';
import { getApiError } from '../auth/auth-api';
import { notesTextKey } from './notes-locking';
import { PRACTICE_PATIENTS_PATH, practicePatientHref } from './practice-api';
import { NoteTag } from './practice-note-ui';
import { ClosedNotes, OpenNotes } from './practice-notes';
import { fetchNotePatients } from './practice-notes-api';
import { archivedLabel } from './practice-patient-ui';
import { LOCK_BUTTON, useNotesAccess, useNotesArea, type NotesAccess } from './use-notes-access';

const linkClass = 'inline-flex min-h-11 items-center self-start text-primary-text underline underline-offset-4';
const cardClass = 'flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-5';

// Com os registros abertos: as fichas que têm algum ou, no endereço de uma ficha, os registros dela.
function ReadableNotes({ userId, heading, access, onFeedback }: {
  userId: string;
  heading: RefObject<HTMLHeadingElement | null>;
  access: NotesAccess;
  onFeedback: (text: string) => void;
}) {
  const { id } = useParams<'id'>();
  const { guarded, lock } = access;
  const patients = useQuery({
    // Junto dos textos: os nomes também saem da memória quando os registros fecham.
    queryKey: [...notesTextKey(userId), 'patients'],
    queryFn: ({ signal }) => guarded(fetchNotePatients(signal)),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const patient = patients.data?.find((item) => item.id === id);

  // Com os registros abertos, Trancar está sempre à mão. Na ficha, ele vem com a lista de registros.
  const lockButton = <Button variant="secondary" className="self-start" {...LOCK_BUTTON} onClick={lock}>Trancar</Button>;

  if (patients.isPending) return <>{lockButton}<ListLoading /></>;
  if (!patients.data) {
    return (
      <div className="flex flex-col items-start gap-3">
        {lockButton}
        <Alert tone="attention">{getApiError(patients.error).message}</Alert>
        <Button variant="secondary" onClick={() => { void patients.refetch(); }}>Tentar de novo</Button>
      </div>
    );
  }
  if (id) {
    if (!patient) return <>{lockButton}<Alert>Não há registros de sessão para mostrar nesta ficha.</Alert></>;
    return (
      <section aria-labelledby="practice-note-patient" className={cardClass}>
        <div className="flex min-w-0 flex-col items-start gap-1">
          <h2 id="practice-note-patient" className="min-w-0 text-2xl font-bold [overflow-wrap:anywhere]">{patient.name}</h2>
          {patient.archivedAt && <NoteTag>{archivedLabel(patient.archivedAt)}</NoteTag>}
        </div>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Registros da sessão</h3>
        <OpenNotes key={patient.id} patientId={patient.id} patientName={patient.name} userId={userId} heading={heading} readOnly
          onFeedback={onFeedback} onLock={lock} guarded={guarded} />
      </section>
    );
  }
  return (
    <>
      {lockButton}
      <ul aria-label="Fichas com registros" className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface px-4 shadow-soft">
        {patients.data.map(({ id: patientId, name, archivedAt, notes }) => (
          <li key={patientId}>
            <Link to={practicePatientHref(patientId)} className="flex min-h-11 min-w-0 flex-col gap-0.5 py-3.5">
              <span className="font-semibold text-primary-text [overflow-wrap:anywhere]">{name}</span>
              <span className="text-sm text-muted">{notes} {notes === 1 ? 'registro' : 'registros'}{archivedAt && ' · Arquivada'}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">
        Só aparecem as fichas que têm registros. Para falar sobre o acesso, use Fale com a equipe, em Conta.
      </p>
    </>
  );
}

// Quem perdeu o convite do Consultório continua lendo e baixando os registros que escreveu, e só isso (DEC-201).
export function PracticeNotesOnly({ userId }: { userId: string }) {
  const { id } = useParams<'id'>();
  const access = useNotesAccess(userId);
  const { heading, setFeedback, status } = useNotesArea(access);
  useEffect(() => {
    setFeedback('');
    heading.current?.focus();
  }, [id, heading, setFeedback]);

  return (
    <>
      <Link to={id ? PRACTICE_PATIENTS_PATH : '/pacientes'} className={linkClass}>{id ? '‹ Todas as fichas' : '‹ Meus pacientes'}</Link>
      <h1 ref={heading} tabIndex={-1} className="text-4xl font-bold">Consultório</h1>
      <Alert announce={false}>
        O Consultório está fechado para a sua conta. Você ainda pode ler e baixar os registros de sessão que escreveu.
      </Alert>
      {access.open
        ? <ReadableNotes userId={userId} heading={heading} access={access} onFeedback={setFeedback} />
        : (
          <section aria-labelledby="practice-notes-title" className={cardClass}>
            <h2 id="practice-notes-title" className="text-sm font-semibold uppercase tracking-wide text-muted">Registros da sessão</h2>
            <ClosedNotes userId={userId} access={access} />
          </section>
        )}
      <p role="status" className="text-sm text-primary-text empty:sr-only">{status}</p>
    </>
  );
}
