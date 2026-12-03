import { Link } from 'react-router';
import { buttonClasses } from '../../components/ui/button-styles';
import { NewBadge } from '../notices/notices-card';
import { useTherapistTeamNotices } from './use-team-notices';

// Cartão dos avisos da equipe em "Meus pacientes" (DEC-155): só aparece quando há aviso publicado.
// Mostra o mais recente em poucas linhas e leva à página com todos os comunicados.
export function TeamNoticesCard() {
  const notices = useTherapistTeamNotices();
  const latest = notices.data?.notices[0];

  if (!latest) return null;

  return (
    <section
      aria-labelledby="team-notices-card-title"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft"
    >
      <h2 id="team-notices-card-title" className="text-lg font-semibold break-words">
        Avisos da equipe do Faísca
      </h2>
      <div className="flex flex-col items-start gap-2">
        {!latest.seen && <NewBadge />}
        <p className="line-clamp-3 w-full break-words whitespace-pre-line">{latest.body}</p>
      </div>
      <Link to="/avisos-equipe" className={`${buttonClasses('secondary')} self-start`}>
        Ver avisos da equipe
      </Link>
    </section>
  );
}
