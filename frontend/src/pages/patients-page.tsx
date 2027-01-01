import { Link } from 'react-router';
import { buttonClasses } from '../components/ui/button-styles';
import { Alert } from '../components/ui/alert';
import { getApiError } from '../features/auth/auth-api';
import { formatDate } from '../features/links/link-format';
import { RedeemCodeForm } from '../features/links/redeem-code-form';
import { useLinkedPatients } from '../features/links/use-links';
import { PrivacyUpdateBanner } from '../features/auth/privacy-consent';
import { statusBadge } from '../features/appointments/agenda-format';
import type { ListedPatient } from '../features/links/links-api';
import { usePatientSummary } from '../features/therapist/use-therapist';
import { toReadLabel } from '../features/therapist/read-format';
import { Avatar } from '../features/profile/avatar';
import { avatarUrls } from '../features/profile/profile-api';
import { useSession } from '../features/auth/use-session';
import { PendingReadReceiptsRequests } from '../features/read-receipts/read-receipts-request';
import { DailyPhraseCard } from '../features/phrases/phrase-components';
import { TeamNoticesCard } from '../features/team-notices/team-notices-card';
import { TeamConversationUnreadCard } from '../features/team-conversations/team-conversation-card';
import { PRACTICE_PATIENTS_PATH } from '../features/practice/practice-api';

// Selo da agenda (DEC-045): "em pausa", "encerrada" ou "sem agenda". Vem do resumo de cada
// paciente, que já passa pela checagem de vínculo; se não carregar, o item só fica sem selo.
function AgendaBadge({ patientId }: { patientId: string }) {
  const { data } = usePatientSummary(patientId);
  // Sem a agenda liberada pelo paciente (DEC-097), não há selo.
  const badge = data?.agendaStatus ? statusBadge(data.agendaStatus, data.pause, data.today) : null;
  if (!badge) return null;
  return <span className="self-start rounded-full border border-border px-2 py-0.5 text-sm text-muted">{badge}</span>;
}

function PatientItem({ patient }: { patient: ListedPatient }) {
  return (
    <li>
      <Link
        to={`/pacientes/${patient.id}`}
        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft transition hover:border-primary"
      >
        <Avatar
          name={patient.name}
          src={patient.avatarVersion ? avatarUrls.patient(patient.id, patient.avatarVersion) : null}
          size="sm"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-lg font-semibold text-primary-text">{patient.name}</span>
          <span className="break-all text-muted">{patient.email}</span>
          <span className="text-sm text-muted">Vinculado desde {formatDate(patient.linkedAt)}</span>
          <span className="flex flex-wrap gap-2">
            {/* Quantos registros a terapeuta ainda tem para ler (DEC-058), num selo neutro. */}
            {patient.unreadCount > 0 && (
              <span className="rounded-full border border-primary px-2 py-0.5 text-sm font-medium text-primary-text">
                {patient.unreadCount} para ler
              </span>
            )}
            <AgendaBadge patientId={patient.id} />
          </span>
        </span>
        <span aria-hidden="true" className="text-2xl text-muted">
          ›
        </span>
      </Link>
    </li>
  );
}

// Total para ler de todos os pacientes (DEC-083): só aparece quando há algo; tudo lido, some, sem
// "parabéns" nem cor de alerta. Os números de cada um ficam na lista logo abaixo.
function ToReadTotal({ patients }: { patients: ListedPatient[] }) {
  const pending = patients.filter((patient) => patient.unreadCount > 0);
  if (pending.length === 0) return null;
  const total = pending.reduce((sum, patient) => sum + patient.unreadCount, 0);

  return (
    <section
      aria-labelledby="to-read-total-title"
      className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6"
    >
      <h2 id="to-read-total-title" className="text-xl font-semibold">
        {toReadLabel(total)}
      </h2>
      <p className="text-muted">de {pending.length === 1 ? '1 paciente' : `${pending.length} pacientes`}</p>
    </section>
  );
}

// Quem tem algo para ler sobe, do maior para o menor número (DEC-083); o resto segue a ordem da API.
// O sort é estável: empates e quem não tem nada para ler mantêm a ordem em que vieram.
function byToRead(patients: ListedPatient[]): ListedPatient[] {
  return [...patients].sort((a, b) => b.unreadCount - a.unreadCount);
}

// "Meus pacientes" (SPEC, "Visão da terapeuta"): o campo de código e a lista de quem tem
// vínculo ativo. Cada item leva aos registros do paciente (/pacientes/:id, DEC-033).
export function PatientsPage() {
  const patients = useLinkedPatients();
  const { data: session } = useSession();

  return (
    <>
      <h1 className="text-4xl font-bold">Meus pacientes</h1>
      <PrivacyUpdateBanner />
      {session?.isPracticeInvited && (
        <Link to={PRACTICE_PATIENTS_PATH} className="rounded-lg border border-border bg-surface p-4 font-semibold text-primary-text shadow-soft">
          Consultório · Pacientes
        </Link>
      )}
      {/* Sem o convite, resta ler e baixar os registros de sessão que ela escreveu (DEC-201). */}
      {session && !session.isPracticeInvited && !!session.practiceNotePatients && (
        <Link to={PRACTICE_PATIENTS_PATH} className="rounded-lg border border-border bg-surface p-4 font-semibold text-primary-text shadow-soft">
          Consultório · Registros de sessão
        </Link>
      )}
      <TeamNoticesCard />
      <TeamConversationUnreadCard />
      {patients.data && <ToReadTotal patients={patients.data} />}
      {/* Pedidos para ver quando ela lê (DEC-118), um por paciente, até ela responder. */}
      {patients.data && <PendingReadReceiptsRequests patients={patients.data} />}
      {/* Frase do dia da profissional (DEC-171), depois do que pede ação: não olha pacientes nem registros. */}
      {session && <DailyPhraseCard key={`phrase:${session.id}`} userId={session.id} audience="professional" />}

      <RedeemCodeForm />

      {session?.professionalKind === 'PSICOLOGIA' && (
        <Link to="/comunidade-psicologa" className="rounded-lg border border-border bg-surface p-4 font-semibold text-primary-text shadow-soft">
          Comunidade de apoio · Gerenciar
        </Link>
      )}

      {/* Atalho do mural de avisos (DEC-080): escrever para todos os pacientes de uma vez. */}
      <section
        aria-labelledby="mural-title"
        className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6"
      >
        <h2 id="mural-title" className="text-xl font-semibold">
          Mural de avisos
        </h2>
        <p className="text-muted">Escreva para todos os seus pacientes de uma vez: férias, feriados, mudança de horário.</p>
        <Link to="/mural" className={`${buttonClasses('secondary')} self-start`}>
          Abrir o mural
        </Link>
      </section>

      <section aria-labelledby="patients-title" className="flex flex-col gap-3">
        <h2 id="patients-title" className="text-2xl font-semibold">
          Vinculados
        </h2>
        {patients.isPending && <p className="text-muted">Carregando…</p>}
        {patients.isError && <Alert tone="attention">{getApiError(patients.error).message}</Alert>}
        {patients.data?.length === 0 && (
          <p className="text-muted">
            Ninguém por aqui ainda. Quando um paciente compartilhar os registros com você, ele aparece nesta lista.
          </p>
        )}
        {patients.data && patients.data.length > 0 && (
          <ul className="flex flex-col gap-3">
            {byToRead(patients.data).map((patient) => (
              <PatientItem key={patient.id} patient={patient} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
