import { Link } from 'react-router';
import { buttonClasses } from '../../components/ui/button-styles';
import { useSession } from '../auth/use-session';
import { NewBadge } from '../notices/notices-card';
import { useTherapistTeamConversationUnread } from './use-team-conversations';

// Cartão discreto em "Meus pacientes" (DEC-156): só aparece quando a profissional aceitou a área
// e há resposta não lida da equipe do Faísca.
export function TeamConversationUnreadCard() {
  const { data: user } = useSession();
  const enabled = Boolean(user?.profiles.therapist && user.privacyAreas.teamSupport);
  const unread = useTherapistTeamConversationUnread(enabled);

  if (!enabled || unread.data !== true) return null;

  return (
    <section
      aria-labelledby="team-conversation-unread-title"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft"
    >
      <div className="flex flex-wrap items-center gap-2">
        <NewBadge />
        <h2 id="team-conversation-unread-title" className="text-lg font-semibold break-words">
          Conversa com a equipe do Faísca
        </h2>
      </div>
      <p className="text-muted">A equipe do Faísca respondeu na sua conversa.</p>
      <Link to="/conversa-equipe" className={`${buttonClasses('secondary')} self-start`}>
        Abrir conversa
      </Link>
    </section>
  );
}
