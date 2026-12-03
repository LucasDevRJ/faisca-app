import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { TextAreaField } from '../components/ui/text-field';
import { getApiError } from '../features/auth/auth-api';
import { useSession } from '../features/auth/use-session';
import { formatDateTime } from '../features/links/link-format';
import { NewBadge } from '../features/notices/notices-card';
import {
  markTeamConversationSeen,
  professionalKindLabel,
  TEAM_MESSAGE_MAX,
  TEAM_MESSAGE_TOPICS,
  teamConversationApiMessage,
  teamMessageBodyError,
} from '../features/team-conversations/team-conversations-api';
import {
  TEAM_CONVERSATIONS_KEY,
  useReplyTeamConversation,
  useTeamConversationDetail,
  useTeamConversations,
} from '../features/team-conversations/use-team-conversations';

const linkClass = 'inline-flex min-h-11 items-center self-start font-medium text-primary-text underline underline-offset-4';

// Caixa de conversas da equipe com psicólogas e psiquiatras (SPEC, "Conversa com a equipe"; DEC-156).
// Restrita a contas em TEAM_SUPPORT_EMAILS com 2FA ativo; zero acesso a registros clínicos.
export function TeamConversationsPage() {
  const { data: user } = useSession();
  const { conversationId } = useParams();
  const canManage = Boolean(user?.isTeamSupport);

  if (!canManage) {
    return (
      <>
        <section className="flex flex-col gap-2">
          <Link to="/conta" className={linkClass}>
            ‹ Conta
          </Link>
          <h1 className="text-3xl font-bold sm:text-4xl">Conversas com profissionais</h1>
        </section>
        <Alert tone="attention">
          Esta área é restrita às contas autorizadas da equipe do Faísca com verificação em duas etapas ativa.
        </Alert>
      </>
    );
  }

  return conversationId ? (
    <TeamConversationDetail key={conversationId} conversationId={conversationId} />
  ) : (
    <TeamConversationsInbox />
  );
}

function TeamConversationsInbox() {
  const inbox = useTeamConversations(true);

  return (
    <>
      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/conta" className={linkClass}>
            ‹ Conta
          </Link>
          <Link to="/equipe/avisos" className={linkClass}>
            Mural da equipe
          </Link>
        </div>
        <h1 className="text-3xl font-bold sm:text-4xl">Conversas com profissionais</h1>
        <p className="text-muted sm:text-lg">
          Mensagens enviadas por psicólogas e psiquiatras para a equipe do Faísca. Sem acesso a registros clínicos.
        </p>
      </section>

      {inbox.isPending && <p role="status" className="text-muted">Carregando conversas…</p>}
      {inbox.isError && <Alert tone="attention">{getApiError(inbox.error).message}</Alert>}
      {inbox.data?.length === 0 && <p className="text-muted">Nenhuma conversa aberta por enquanto.</p>}
      {inbox.data && inbox.data.length > 0 && (
        <ul className="flex flex-col gap-3">
          {inbox.data.map((item) => (
            <li key={item.id}>
              <Link
                to={`/equipe/conversas/${item.id}`}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 shadow-soft transition hover:border-primary"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {item.unread && (
                    <span aria-hidden="true">
                      <NewBadge />
                    </span>
                  )}
                  <span className="text-lg font-semibold text-primary-text wrap-anywhere">
                    {item.therapist.name}
                    {item.unread && <span className="sr-only">, mensagem nova</span>}
                  </span>
                  <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
                    {professionalKindLabel(item.therapist.professionalKind)}
                  </span>
                  {item.lastTopic && (
                    <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
                      {TEAM_MESSAGE_TOPICS[item.lastTopic]}
                    </span>
                  )}
                </div>
                <p className="text-sm break-all text-muted">{item.therapist.email}</p>
                {item.lastMessage && (
                  <p className="w-full text-sm text-muted wrap-anywhere">
                    {item.lastMessage.mine ? 'Equipe: ' : ''}
                    {item.lastMessage.preview} ·{' '}
                    <time dateTime={item.lastMessage.createdAt}>{formatDateTime(item.lastMessage.createdAt)}</time>
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TeamConversationDetail({ conversationId }: { conversationId: string }) {
  const cache = useQueryClient();
  const detail = useTeamConversationDetail(conversationId, true);
  const reply = useReplyTeamConversation(conversationId);

  const [body, setBody] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [status, setStatus] = useState('');
  const seenIdRef = useRef<string | null>(null);

  const firstPage = detail.data?.pages[0];
  const conversation = firstPage?.conversation;
  const messages = detail.data?.pages.flatMap((page) => page.messages).reverse() ?? [];
  const newestId = firstPage?.messages[0]?.id;

  useEffect(() => {
    if (!newestId || seenIdRef.current === newestId) return;
    seenIdRef.current = newestId;
    markTeamConversationSeen(conversationId, newestId)
      .then(() => cache.invalidateQueries({ queryKey: TEAM_CONVERSATIONS_KEY }))
      .catch(() => {
        seenIdRef.current = null;
      });
  }, [newestId, conversationId, cache]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = teamMessageBodyError(body);
    setFieldError(error);
    if (error) return;
    setStatus('');
    reply.mutate(
      { body: body.trim() },
      {
        onSuccess: () => {
          setBody('');
          setStatus('Resposta enviada.');
        },
      },
    );
  }

  return (
    <>
      <section className="flex min-w-0 flex-col gap-2">
        <Link to="/equipe/conversas" className={linkClass}>
          ‹ Conversas com profissionais
        </Link>
        <h1 className="text-3xl font-bold wrap-anywhere sm:text-4xl">
          {conversation ? conversation.therapist.name : 'Conversa'}
        </h1>
        {conversation && (
          <p className="text-muted">
            {professionalKindLabel(conversation.therapist.professionalKind)} ·{' '}
            <span className="break-all">{conversation.therapist.email}</span>
            {conversation.lastTopic && ` · ${TEAM_MESSAGE_TOPICS[conversation.lastTopic]}`}
          </p>
        )}
      </section>

      {detail.isPending && <p role="status" className="text-muted">Carregando mensagens…</p>}
      {detail.isError && <Alert tone="attention">{getApiError(detail.error).message}</Alert>}

      {detail.isSuccess && (
        <section className="flex min-w-0 flex-col gap-4">
          {detail.hasNextPage && (
            <Button
              variant="secondary"
              className="self-start"
              disabled={detail.isFetchingNextPage}
              onClick={() => void detail.fetchNextPage()}
            >
              {detail.isFetchingNextPage ? 'Carregando…' : 'Ver mensagens anteriores'}
            </Button>
          )}

          {messages.length === 0 ? (
            <p className="text-muted">Nenhuma mensagem nesta conversa.</p>
          ) : (
            <ol aria-label="Histórico de mensagens" className="flex flex-col gap-3">
              {messages.map((message) => (
                <li
                  key={message.id}
                  className={`w-fit max-w-[95%] rounded-lg border border-border bg-surface p-3 shadow-soft ${
                    message.mine ? 'self-end' : ''
                  }`}
                >
                  <p className="text-sm text-muted wrap-anywhere">
                    {message.mine ? 'Equipe do Faísca' : conversation?.therapist.name ?? 'Profissional'} ·{' '}
                    {TEAM_MESSAGE_TOPICS[message.topic]} ·{' '}
                    <time dateTime={message.createdAt}>{formatDateTime(message.createdAt)}</time>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{message.body}</p>
                </li>
              ))}
            </ol>
          )}

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6"
          >
            {reply.isError && <Alert tone="attention">{teamConversationApiMessage(reply.error)}</Alert>}
            <TextAreaField
              label="Resposta da equipe"
              hint="A profissional recebe um aviso neutro, sem o texto da resposta."
              rows={4}
              limit={TEAM_MESSAGE_MAX}
              value={body}
              disabled={reply.isPending}
              onChange={(event) => {
                setBody(event.target.value);
                if (fieldError) setFieldError(undefined);
              }}
              error={fieldError}
            />
            <Button type="submit" disabled={reply.isPending} className="self-start">
              {reply.isPending ? 'Enviando…' : 'Enviar resposta'}
            </Button>
          </form>

          <p role="status" className="text-primary-text empty:hidden">
            {status}
          </p>
        </section>
      )}
    </>
  );
}
