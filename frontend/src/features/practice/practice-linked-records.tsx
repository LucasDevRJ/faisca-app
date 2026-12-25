import { Link } from 'react-router';
import { buttonClasses } from '../../components/ui/button-styles';
import { usePatientSyntheses } from '../ai-synthesis/use-ai-synthesis';
import { useSession } from '../auth/use-session';
import { AI_SYNTHESIS_SHOWN } from '../auth/privacy-version';
import { AREA_LABEL } from '../links/professional-labels';
import { useLinkedPatients } from '../links/use-links';
import { useSessionPriorities } from '../session-priorities/use-session-priorities';
import { usePatientSummary } from '../therapist/use-therapist';

const recordLink = 'inline-flex min-h-11 items-center text-primary-text underline underline-offset-4';

// O Consultório aponta para as leituras existentes. Cada uma aplica de novo as
// permissões da área e só é buscada enquanto a ficha tem o vínculo ativo.
export function PracticeLinkedRecords({ patientId }: { patientId: string }) {
  const { data: user } = useSession();
  const summary = usePatientSummary(patientId);
  const linkedPatients = useLinkedPatients();
  const access = summary.isSuccess ? summary.data.access : undefined;
  const synthesisEnabled = AI_SYNTHESIS_SHOWN && access?.kind === 'PSICOLOGIA' && Boolean(user?.privacyAreas.aiSynthesis)
    && linkedPatients.isSuccess && linkedPatients.data.some((p) => p.id === patientId && p.aiSynthesis === 'ON');
  const priorityEnabled = access?.kind === 'PSICOLOGIA' && access.sharedAreas.length > 0;
  const priorities = useSessionPriorities({ patientId, enabled: priorityEnabled, watch: priorityEnabled });
  const syntheses = usePatientSyntheses(patientId, synthesisEnabled);
  const patientHref = '/pacientes/' + encodeURIComponent(patientId);

  if (summary.isPending) return <p role="status" className="text-sm text-muted">Conferindo o compartilhamento…</p>;
  if (!access) return <p className="text-sm text-muted">Os registros compartilhados estão indisponíveis.</p>;

  const priorityCount = priorityEnabled && priorities.isSuccess ? priorities.data.records.length : 0;
  const synthesisReady = synthesisEnabled && syntheses.isSuccess && syntheses.data.some((s) => s.status === 'PRONTA');

  return (
    <div className="flex flex-col gap-3 text-sm">
      {access.sharedAreas.length ? (
        <div className="flex flex-col gap-2.5">
          <p className="font-semibold">Áreas liberadas</p>
          <ul className="flex flex-wrap gap-1.5" aria-label="Áreas liberadas">
            {access.sharedAreas.map((area) => (
              <li key={area} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary-text">
                {AREA_LABEL[area]}
              </li>
            ))}
          </ul>
          <Link to={patientHref} className={buttonClasses('primary', 'self-start')}>Abrir registros compartilhados</Link>
        </div>
      ) : <p className="text-muted">O paciente ainda não liberou áreas para este vínculo.</p>}
      {priorityCount > 0 && (
        <div className="rounded-md border border-border bg-bg px-3 py-2">
          <p className="font-semibold">Para a próxima sessão</p>
          <Link to={patientHref + '?aba=para-ler'} className={recordLink}>
            {priorityCount === 1 ? '1 registro marcado' : priorityCount + ' registros marcados'}
          </Link>
        </div>
      )}
      {synthesisReady && (
        <div className="rounded-md border border-border bg-bg px-3 py-2">
          <p className="font-semibold">Síntese do período</p>
          <p className="text-muted">Disponível nos registros compartilhados.</p>
        </div>
      )}
    </div>
  );
}
