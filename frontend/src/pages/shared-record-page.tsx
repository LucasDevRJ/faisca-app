import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Link, Navigate, useParams } from 'react-router';
import { Button } from '../components/ui/button';
import { useSession } from '../features/auth/use-session';
import { recordLinkHref } from '../features/record-links/record-links-format';
import { fetchSharedRecord } from '../features/record-shares/record-shares-api';

export function SharedRecordPage() {
  const { id = '' } = useParams();
  const { data: user } = useSession();
  const target = useQuery({
    queryKey: ['record-share-target', user?.id, id],
    queryFn: ({ signal }) => fetchSharedRecord(id, signal),
    enabled: Boolean(user?.profiles.therapist),
    gcTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });

  if (user?.profiles.therapist && !target.isPaused && (target.isFetching || target.isPending)) {
    return <p role="status" className="text-muted">Verificando o link…</p>;
  }
  if (user?.profiles.therapist && target.isSuccess && target.isFetchedAfterMount) {
    return <Navigate replace to={recordLinkHref(target.data.record, target.data.patientId)} />;
  }

  const status = isAxiosError(target.error) ? target.error.response?.status : undefined;
  const canRetry = target.isPaused || (target.isError && (status === undefined || status >= 500 || status === 429));
  return (
    <section className="flex flex-col items-start gap-3" aria-labelledby="record-share-title">
      <h1 id="record-share-title" className="text-2xl font-bold">Link indisponível</h1>
      <p className="text-muted">{canRetry ? 'Não foi possível verificar o link agora. Tente de novo em instantes.' : 'Este link não pode ser aberto com a sua conta.'}</p>
      {canRetry && <Button variant="secondary" onClick={() => void target.refetch()}>Tentar de novo</Button>}
      <Link to="/" className="inline-flex min-h-11 items-center text-primary-text underline underline-offset-4">Voltar ao início</Link>
    </section>
  );
}
