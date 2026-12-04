import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { Dialog, DialogFooter, DialogForm } from '../components/ui/dialog';
import { fieldClasses } from '../components/ui/field-styles';
import { TextAreaField } from '../components/ui/text-field';
import { getApiError } from '../features/auth/auth-api';
import { PrivacyConsentGate } from '../features/auth/privacy-consent';
import { useSession } from '../features/auth/use-session';
import { formatDateTime } from '../features/links/link-format';
import {
  fetchTherapistTeamConversation,
  formatConversationTxt,
  markTherapistTeamConversationSeen,
  TEAM_MESSAGE_MAX,
  TEAM_MESSAGE_TOPICS,
  TEAM_TOPIC_LIST,
  teamConversationApiMessage,
  teamMessageBodyError,
  type TeamMessage,
  type TeamMessageTopic,
} from '../features/team-conversations/team-conversations-api';
import {
  THERAPIST_TEAM_UNREAD_KEY,
  useDeleteTherapistTeamConversation,
  useSendTherapistTeamMessage,
  useTherapistTeamConversation,
} from '../features/team-conversations/use-team-conversations';

const linkClass = 'inline-flex min-h-11 items-center self-start font-medium text-primary-text underline underline-offset-4';

// Conversa privada da profissional com a equipe do Faísca (SPEC, "Conversa com a equipe"; DEC-156).
export function TeamConversationPage() {
  const { data: user } = useSession();
  if (!user) return null;

  return (
    <>
      <section className="flex flex-col gap-2">
        <Link to="/conta" className={linkClass}>
          ‹ Conta
        </Link>
        <h1 className="text-3xl font-bold sm:text-4xl">Conversa com a equipe</h1>
        <p className="text-muted sm:text-lg">
          Envie sugestões, relate problemas, tire dúvidas ou sugira revisão de textos do app. A resposta pode levar
          alguns dias, e a equipe não vê se você leu.
        </p>
      </section>

      {!user.privacyAreas.teamSupport ? (
        <PrivacyConsentGate area="teamSupport" audience="therapist" />
      ) : (
        <TeamConversationThread />
      )}
    </>
  );
}

function TeamConversationThread() {
  const cache = useQueryClient();
  const thread = useTherapistTeamConversation(true);
  const send = useSendTherapistTeamMessage();
  const remove = useDeleteTherapistTeamConversation();

  const [body, setBody] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [newTopic, setNewTopic] = useState<TeamMessageTopic | null>(null);
  const [status, setStatus] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const exportAbort = useRef<AbortController | null>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const seenIdRef = useRef<string | null>(null);
  const topicFieldId = useId();

  useEffect(() => () => exportAbort.current?.abort(), []);

  const latestPage = thread.data?.pages[0];
  const previousTopic = latestPage?.lastTopic ?? undefined;
  const topic: TeamMessageTopic = newTopic ?? previousTopic ?? 'SUGESTAO';
  const choosingTopic = previousTopic === undefined || newTopic !== null;

  const messages = thread.data?.pages.flatMap((page) => page.messages).reverse() ?? [];
  const newestId = latestPage?.messages[0]?.id;

  // Ao abrir a conversa ou chegar mensagem nova, marca o "visto" individual (nunca exposto à equipe).
  useEffect(() => {
    if (!newestId || seenIdRef.current === newestId) return;
    seenIdRef.current = newestId;
    markTherapistTeamConversationSeen(newestId)
      .then(() => cache.invalidateQueries({ queryKey: THERAPIST_TEAM_UNREAD_KEY }))
      .catch(() => {
        seenIdRef.current = null;
      });
  }, [newestId, cache]);

  const canDownload = thread.isSuccess && messages.length > 0;
  useEffect(() => {
    if (!canDownload) exportAbort.current?.abort();
  }, [canDownload]);

  const download = useMutation({
    mutationFn: async () => {
      const controller = new AbortController();
      exportAbort.current = controller;
      const rows: TeamMessage[] = [];
      let before: string | undefined;
      do {
        const page = await fetchTherapistTeamConversation(before, controller.signal);
        rows.push(...page.messages);
        before = page.next ?? undefined;
      } while (before);
      if (controller.signal.aborted) return;
      const file = new Blob([formatConversationTxt(rows)], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'faisca-conversa-equipe.txt';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    },
    gcTime: 0,
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = teamMessageBodyError(body);
    setFieldError(error);
    if (error) return;
    setStatus('');
    send.mutate(
      { topic, body: body.trim() },
      {
        onSuccess: () => {
          setBody('');
          setNewTopic(null);
          setStatus('Mensagem enviada para a equipe.');
        },
      },
    );
  }

  function closeDeleteDialog(deleted: boolean) {
    setDeleteOpen(false);
    remove.reset();
    if (deleted) {
      seenIdRef.current = null;
      setNewTopic(null);
      setStatus('Conversa apagada.');
      queueMicrotask(() => composerRef.current?.querySelector('textarea')?.focus());
    } else {
      queueMicrotask(() => deleteTriggerRef.current?.focus());
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="rounded-lg border border-border border-l-4 border-l-primary bg-surface p-4 text-sm text-text shadow-soft">
        <p className="font-semibold">
          Não escreva nomes nem dados dos seus pacientes. Para falar de um registro, descreva a tela, sem o conteúdo.
        </p>
        <p className="mt-1 text-muted">
          Se preferir falar por e-mail, escreva para{' '}
          <a
            href="mailto:suporte@minhafaisca.com.br"
            className="font-medium break-all text-primary-text underline underline-offset-4"
          >
            suporte@minhafaisca.com.br
          </a>
          .
        </p>
      </div>

      {thread.isPending && <p role="status" className="text-muted">Carregando conversa…</p>}
      {thread.isError && <Alert tone="attention">{getApiError(thread.error).message}</Alert>}

      {thread.isSuccess && (
        <>
          {messages.length > 4 && (
            <Button
              variant="secondary"
              className="self-start"
              onClick={() => composerRef.current?.querySelector('textarea')?.focus()}
            >
              Ir para escrever mensagem
            </Button>
          )}

          {thread.hasNextPage && (
            <Button
              variant="secondary"
              className="self-start"
              disabled={thread.isFetchingNextPage}
              onClick={() => void thread.fetchNextPage()}
            >
              {thread.isFetchingNextPage ? 'Carregando…' : 'Ver mensagens anteriores'}
            </Button>
          )}

          {messages.length === 0 ? (
            <p className="text-muted">
              Ainda não há mensagens por aqui. Escolha um assunto abaixo para começar a conversar com a equipe.
            </p>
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
                    {message.mine ? 'Você' : 'Equipe do Faísca'} · {TEAM_MESSAGE_TOPICS[message.topic]} ·{' '}
                    <time dateTime={message.createdAt}>{formatDateTime(message.createdAt)}</time>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{message.body}</p>
                </li>
              ))}
            </ol>
          )}

          <div
            ref={composerRef}
            className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6"
          >
            {previousTopic && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {!choosingTopic && (
                  <p className="text-muted">
                    Assunto atual: <strong>{TEAM_MESSAGE_TOPICS[topic]}</strong>
                  </p>
                )}
                <Button
                  variant="ghost"
                  disabled={send.isPending}
                  aria-expanded={choosingTopic}
                  aria-controls={choosingTopic ? topicFieldId : undefined}
                  onClick={() => setNewTopic(choosingTopic ? null : topic)}
                >
                  {choosingTopic ? 'Manter assunto anterior' : 'Mudar de assunto'}
                </Button>
              </div>
            )}

            {choosingTopic && (
              <label htmlFor={topicFieldId} className="flex flex-col gap-1.5 font-medium">
                Assunto
                <select
                  id={topicFieldId}
                  className={`${fieldClasses} min-h-11`}
                  value={topic}
                  disabled={send.isPending}
                  onChange={(event) => setNewTopic(event.target.value as TeamMessageTopic)}
                >
                  {TEAM_TOPIC_LIST.map((item) => (
                    <option key={item.topic} value={item.topic}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
              {send.isError && <Alert tone="attention">{teamConversationApiMessage(send.error)}</Alert>}
              <TextAreaField
                label="Sua mensagem"
                rows={4}
                limit={TEAM_MESSAGE_MAX}
                value={body}
                disabled={send.isPending}
                onChange={(event) => {
                  setBody(event.target.value);
                  if (fieldError) setFieldError(undefined);
                }}
                error={fieldError}
              />
              <Button type="submit" disabled={send.isPending} className="self-start">
                {send.isPending ? 'Enviando…' : 'Enviar mensagem'}
              </Button>
            </form>
          </div>

          {/* Sempre montado, para o leitor de tela anunciar quando o texto muda. */}
          <p role="status" className="text-primary-text empty:hidden">
            {status}
          </p>

          {canDownload && (
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" disabled={download.isPending} onClick={() => download.mutate()}>
                {download.isPending ? 'Preparando cópia…' : 'Baixar cópia (.txt)'}
              </Button>
              <Button
                ref={deleteTriggerRef}
                variant="secondary"
                disabled={remove.isPending}
                onClick={() => {
                  setStatus('');
                  remove.reset();
                  setDeleteOpen(true);
                }}
              >
                Apagar conversa
              </Button>
            </div>
          )}
          {download.isError && <Alert tone="attention">{getApiError(download.error).message}</Alert>}
        </>
      )}

      {deleteOpen && (
        <Dialog
          title="Apagar conversa com a equipe?"
          description="Todas as mensagens desta conversa somem do aplicativo na hora. Não dá para desfazer."
          onClose={() => closeDeleteDialog(false)}
        >
          <DialogForm
            onSubmit={(event) => {
              event.preventDefault();
              remove.mutate(undefined, { onSuccess: () => closeDeleteDialog(true) });
            }}
            error={remove.error ? getApiError(remove.error).message : null}
          >
            <DialogFooter>
              <Button variant="secondary" onClick={() => closeDeleteDialog(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={remove.isPending}>
                {remove.isPending ? 'Apagando…' : 'Apagar conversa'}
              </Button>
            </DialogFooter>
          </DialogForm>
        </Dialog>
      )}
    </section>
  );
}
