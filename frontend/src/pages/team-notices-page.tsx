import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Alert } from '../components/ui/alert';
import { LongText } from '../components/ui/long-text';
import { getApiError } from '../features/auth/auth-api';
import { formatDate } from '../features/links/link-format';
import { NewBadge } from '../features/notices/notices-card';
import { wasEdited } from '../features/team-notices/team-notices-api';
import { useMarkTeamNoticesSeen, useTherapistTeamNotices } from '../features/team-notices/use-team-notices';

// Avisos da equipe do Faísca para psicólogas e psiquiatras (SPEC, "Mural da equipe"; DEC-155).
// Ao abrir, os novos passam a "já vistos" na API, mas o selo "Novo" continua até a próxima visita.
export function TeamNoticesPage() {
  const notices = useTherapistTeamNotices();
  const markSeen = useMarkTeamNoticesSeen();
  const marked = useRef(false);

  // Uma vez por visita, só o que ainda não foi visto. O ref segura o StrictMode, que monta duas vezes.
  useEffect(() => {
    const unseen = notices.data?.notices.filter((notice) => !notice.seen).map((notice) => notice.id) ?? [];
    if (marked.current || unseen.length === 0) return;
    marked.current = true;
    markSeen.mutate(unseen);
  }, [notices.data, markSeen]);

  return (
    <>
      <section className="flex flex-col gap-2">
        <Link
          to="/pacientes"
          className="inline-flex min-h-11 items-center self-start font-medium text-primary-text underline underline-offset-4"
        >
          ‹ Meus pacientes
        </Link>
        <h1 className="text-3xl font-bold break-words sm:text-4xl">Avisos da equipe do Faísca</h1>
        <p className="text-muted sm:text-lg">
          Comunicados gerais da equipe sobre o aplicativo. A equipe não vê quem leu.
        </p>
      </section>

      {notices.isPending && <p className="text-muted">Carregando…</p>}
      {notices.isError && <Alert tone="attention">{getApiError(notices.error).message}</Alert>}
      {notices.data?.notices.length === 0 && (
        <p className="text-muted">
          Nenhum aviso por enquanto. Quando a equipe do Faísca publicar um comunicado, ele aparece aqui.
        </p>
      )}
      {notices.data && notices.data.notices.length > 0 && (
        <ul className="flex flex-col gap-3">
          {notices.data.notices.map((notice) => (
            <li key={notice.id}>
              <article
                aria-label={`Aviso de ${formatDate(notice.createdAt)}`}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 shadow-soft"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {!notice.seen && <NewBadge />}
                  <p className="text-sm text-muted">
                    {formatDate(notice.createdAt)}
                    {wasEdited(notice) && ` · editado em ${formatDate(notice.updatedAt)}`}
                  </p>
                </div>
                <LongText text={notice.body} />
              </article>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
