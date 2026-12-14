import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { api } from '../../lib/api';
import { formatDayHeading, nowTimeInAppZone, todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { CONSULTATION_INVITATIONS_PATH, useConsultationInvitations } from './use-consultation-invitations';

type InvitationAction = { id: string; decision: 'ACCEPT' | 'DECLINE' };

export function ConsultationInvitations({ canAccept }: { canAccept: boolean }) {
  const invitations = useConsultationInvitations();
  const client = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const result = useRef<HTMLParagraphElement>(null);
  const respond = useMutation({
    mutationFn: async ({ id, decision }: InvitationAction) => {
      await api.put(`${CONSULTATION_INVITATIONS_PATH}/${encodeURIComponent(id)}`, { decision });
    },
    onSuccess: (_, { decision }) => {
      setFeedback(decision === 'ACCEPT' ? 'Consulta adicionada à sua agenda.' : 'Convite recusado.');
      requestAnimationFrame(() => result.current?.focus());
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['appointments'] }),
  });

  const visible = invitations.isSuccess && invitations.isFetchedAfterMount ? invitations.data : [];
  return (
    <>
      {visible.length > 0 && (
        <section aria-label="Convites de consulta" className="grid gap-3">
          <h2 className="text-xl font-semibold">Convites de consulta</h2>
          {visible.map((invite) => {
            const startsAt = new Date(invite.startsAt);
            return (
              <article key={invite.id} className="grid gap-2 rounded-lg border border-border bg-surface p-4">
                <h3 className="font-semibold first-letter:uppercase">{formatDayHeading(todayInAppZone(startsAt))} às {nowTimeInAppZone(startsAt)}</h3>
                <p className="text-muted [overflow-wrap:anywhere]">Enviado por {invite.professionalName}</p>
                {invite.status === 'WITHDRAWN' ? <p>Consulta desmarcada pela profissional.</p> : (
                  <>
                    <p className="text-muted">
                      {canAccept ? 'Ao aceitar, essa consulta entra na sua agenda. A profissional vê sua resposta.'
                        : 'Leia e aceite o aviso da agenda para confirmar a consulta.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button disabled={respond.isPending || !canAccept} onClick={() => respond.mutate({ id: invite.id, decision: 'ACCEPT' })}>Aceitar convite</Button>
                      <Button variant="secondary" disabled={respond.isPending} onClick={() => respond.mutate({ id: invite.id, decision: 'DECLINE' })}>Recusar</Button>
                    </div>
                  </>
                )}
                {respond.error && respond.variables?.id === invite.id && <Alert tone="attention">{getApiError(respond.error).message}</Alert>}
              </article>
            );
          })}
        </section>
      )}
      {invitations.isError && getApiError(invitations.error).status !== 404 && (
        <Alert tone="attention">Não foi possível conferir os convites. <Button variant="ghost" onClick={() => invitations.refetch()}>Tentar de novo</Button></Alert>
      )}
      {respond.error && !visible.some(({ id }) => respond.variables?.id === id) && <Alert tone="attention">{getApiError(respond.error).message}</Alert>}
      <p ref={result} tabIndex={-1} role="status" className="text-primary-text empty:sr-only">{feedback}</p>
    </>
  );
}
