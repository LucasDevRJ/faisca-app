import { useEffect, useRef, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, NavLink } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { getApiError } from '../auth/auth-api';
import { SESSION_QUERY_KEY, useSession } from '../auth/use-session';
import { acceptPracticeNotice, practiceKey, PRACTICE_PATIENTS_PATH, type PracticeNotice } from './practice-api';
import { PRACTICE_FINANCE_PATH } from './practice-finance-api';
import { isPassingFailure, needsPracticeTwoFactor, usePracticeNotice } from './use-practice';

export const PRACTICE_AGENDA_PATH = '/consultorio/agenda';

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

export function PracticeAccess({ title, children }: { title: string; children: (userId: string) => ReactNode }) {
  const { data: user } = useSession();
  const notice = usePracticeNotice();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [title]);
  // O convite acabou com o app aberto: a conta em memória ainda diz que ele vale. Conferir de novo tira os atalhos
  // do Consultório e, para quem escreveu registros de sessão, abre a leitura deles (DEC-201).
  const client = useQueryClient();
  const uninvited = !!user?.isPracticeInvited && notice.isError && getApiError(notice.error).code === 'FORBIDDEN';
  useEffect(() => {
    if (uninvited) void client.invalidateQueries({ queryKey: SESSION_QUERY_KEY, exact: true });
  }, [uninvited, client]);
  // O aviso é conferido a cada 30 segundos. Uma falha passageira não fecha a tela, que pode ter algo por
  // salvar; uma recusa da API fecha.
  const failed = notice.isError && !(notice.data && isPassingFailure(notice.error));

  return (
    <>
      <Link to="/pacientes" className="inline-flex min-h-11 items-center self-start text-primary-text underline underline-offset-4">
        ‹ Meus pacientes
      </Link>
      {user?.isPracticeInvited && (
        <nav aria-label="Consultório" className="flex flex-wrap gap-2">
          <NavLink to={PRACTICE_PATIENTS_PATH} className={({ isActive }) => buttonClasses(isActive ? 'primary' : 'secondary')}>Pacientes</NavLink>
          <NavLink to={PRACTICE_AGENDA_PATH} className={({ isActive }) => buttonClasses(isActive ? 'primary' : 'secondary')}>Agenda</NavLink>
          <NavLink to={PRACTICE_FINANCE_PATH} className={({ isActive }) => buttonClasses(isActive ? 'primary' : 'secondary')}>Financeiro</NavLink>
        </nav>
      )}
      <header>
        <p className="font-medium text-primary-text">Consultório</p>
        <h1 ref={heading} tabIndex={-1} className="text-4xl font-bold">{title}</h1>
      </header>
      {(notice.isPending || (!!notice.data && !failed && !notice.isFetchedAfterMount)) &&
        <p role="status" className="text-muted">Carregando Consultório…</p>}
      {failed && (
        <div className="flex flex-col items-start gap-3">
          <Alert tone="attention">{getApiError(notice.error).message}</Alert>
          {needsPracticeTwoFactor(notice.error)
            ? <Link to="/conta#two-factor-title" className={buttonClasses('secondary')}>Abrir segurança da conta</Link>
            : getApiError(notice.error).status !== 403
              && <Button variant="secondary" onClick={() => { void notice.refetch(); }}>Tentar de novo</Button>}
        </div>
      )}
      {user && notice.data && !failed && notice.isFetchedAfterMount && (notice.data.accepted
        ? children(user.id)
        : <PracticePrivacy notice={notice.data} userId={user.id} />)}
    </>
  );
}
