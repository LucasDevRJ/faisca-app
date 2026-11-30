import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { getApiError } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { askHelp, HELP_ASSISTANT_ENABLED, type HelpAnswer } from './help-assistant-api';

export function HelpAssistant() {
  return HELP_ASSISTANT_ENABLED ? <SignedInHelpAssistant /> : null;
}

function SignedInHelpAssistant() {
  const { data: user } = useSession();
  return user ? <HelpAssistantPanel key={user.id} /> : null;
}

function SparkIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7Z" />
      <path d="M19 15.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5Z" />
    </svg>
  );
}

function HelpAssistantPanel() {
  const [open, setOpen] = useState(false);
  const dialogId = useId();
  const close = () => setOpen(false);

  return (
    <>
      <Button
        aria-label="Abrir ajuda com IA"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 z-10 size-11 rounded-full! px-0! shadow-soft sm:right-4 sm:left-auto sm:w-auto sm:px-4!"
        onClick={() => setOpen(true)}
      >
        <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.6-3.2A8.5 8.5 0 1 1 21 11.5Z" />
          <path d="M10.5 9a2 2 0 1 1 3 1.7c-.7.4-1 .8-1 1.8m0 3h.01" />
        </svg>
        <span className="hidden sm:inline">Ajuda com IA</span>
      </Button>
      {open && (
        <Dialog
          id={dialogId}
          size="side"
          icon={<SparkIcon className="size-5" />}
          title="Faísquinha"
          description="Assistente de IA · usa o guia do Faísca"
          onClose={close}
        >
          <HelpAssistantChat onFollowSource={close} />
        </Dialog>
      )}
    </>
  );
}

// Atalhos com a pergunta inteira: a pessoa vê o que vai para o campo antes de tocar (DEC-149).
const suggestions = ['Como ligo dois registros?', 'Como funciona o ciclo da consulta?'];

type Turn = { question: string; reply?: { answer: HelpAnswer } | { error: string } };

const assistantBubble = 'w-fit max-w-[92%] rounded-xl rounded-bl-sm border border-border bg-surface px-3 py-2';

function HelpAssistantChat({ onFollowSource }: { onFollowSource: () => void }) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const sending = useRef(false);
  const privacyId = useId();
  const limitId = useId();
  const mutation = useMutation({ mutationFn: askHelp, retry: false, gcTime: 0 });
  const length = question.trim().length;

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current || length < 3 || length > 500) return;
    sending.current = true;
    const sent = question.trim();
    setQuestion('');
    input.current?.focus({ preventScroll: true });
    setTurns((current) => [...current, { question: sent }]);
    let reply: Turn['reply'];
    try {
      reply = { answer: await mutation.mutateAsync(sent) };
    } catch (error) {
      reply = { error: getApiError(error).message };
    } finally {
      mutation.reset();
      sending.current = false;
    }
    setTurns((current) => [...current.slice(0, -1), { question: sent, reply }]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={log} role="log" aria-label="Conversa com a Faísquinha" className="min-h-24 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-bg px-4 py-4 sm:px-5">
        <div className="space-y-2">
          <p className={`${assistantBubble} text-sm`}>
            Oi! Eu sou a Faísquinha. Tiro dúvidas sobre como usar o Faísca, sempre com o que está no guia. Sobre o tratamento, quem orienta é a sua profissional. O que você quer saber?
          </p>
          <p className="text-sm text-muted">Experimente perguntar:</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggested) => (
              <Button key={suggested} variant="secondary" className="rounded-2xl! border-field-border px-3! text-left text-sm" disabled={mutation.isPending} onClick={() => {
                setQuestion(suggested);
                input.current?.focus();
              }}>{suggested}</Button>
            ))}
          </div>
        </div>
        {turns.map(({ question: sent, reply }, index) => (
          <div key={index} className="space-y-2">
            <div className="ml-auto w-fit max-w-[92%] rounded-xl rounded-br-sm bg-primary/15 px-3 py-2">
              <p className="text-sm font-semibold">Você</p>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{sent}</p>
            </div>
            <div className={assistantBubble}>
              <p className="text-sm font-semibold">Faísquinha</p>
              {!reply ? (
                <p className="text-sm text-muted">Procurando no guia…</p>
              ) : 'error' in reply ? (
                <p role="alert" className="[overflow-wrap:anywhere] text-muted">{reply.error}</p>
              ) : (
                <>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{reply.answer.answer}</p>
                  {reply.answer.sources.length > 0 && (
                    <nav aria-label="Fontes da resposta" className="mt-2 flex flex-col items-start">
                      {reply.answer.sources.map((source) => (
                        <Link key={source.href} to={source.href} onClick={onFollowSource} className="inline-flex min-h-11 items-center text-sm text-primary-text underline">
                          {source.title}
                        </Link>
                      ))}
                    </nav>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      {/* Aviso de envio e limite diário sempre visíveis antes do envio (DEC-145). */}
      <form onSubmit={submit} className="shrink-0 space-y-2 border-t border-border bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
        <p id={privacyId} className="flex gap-2 text-sm text-muted">
          <svg aria-hidden="true" className="mt-0.5 size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <span>
            Ao autorizar, você envia esta pergunta e trechos do guia à OpenAI. Evite dados pessoais.{' '}
            <a href="/privacidade#ajuda-ia" target="_blank" rel="noreferrer" className="text-primary-text underline">
              Aviso de privacidade<span className="sr-only"> (abre em outra aba)</span>
            </a>
            <svg aria-hidden="true" className="ml-1 inline size-3.5 align-[-2px] text-primary-text" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
          </span>
        </p>
        {/* Campo e botão na mesma caixa; o anel de foco é da caixa quando o foco está no campo.
            No celular estreito, o botão desce para baixo do campo, dentro da caixa. */}
        <div className="flex flex-wrap items-end justify-end gap-x-2 gap-y-1 rounded-md border-[1.5px] border-field-border bg-bg py-1 pr-1 pl-3 transition-colors hover:border-primary/70 has-[textarea:focus-visible]:border-primary has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-primary has-aria-invalid:border-accent-text motion-reduce:transition-none">
          <textarea
            ref={input}
            aria-label="Sua dúvida sobre o aplicativo"
            aria-describedby={`${privacyId} ${limitId}`}
            aria-invalid={length > 500 || undefined}
            className="min-h-11 min-w-0 basis-full resize-none bg-transparent sm:basis-0 sm:flex-1 py-2 text-text outline-hidden placeholder:text-muted"
            rows={2}
            placeholder="Escreva sua pergunta"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <Button type="submit" className="shrink-0 px-3! text-sm" disabled={mutation.isPending || length < 3 || length > 500}>Autorizar e enviar</Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p id={limitId} role="status" className="text-sm text-muted">{length > 500 ? 'A pergunta pode ter até 500 caracteres.' : 'Até 10 perguntas por dia. Tentativas com falha também contam.'}</p>
          {turns.length > 0 && (
            <Button variant="ghost" className="-mr-2 px-2! text-sm hover:bg-bg" disabled={mutation.isPending} onClick={() => {
              setTurns([]);
              setQuestion('');
              input.current?.focus();
            }}>Limpar conversa</Button>
          )}
        </div>
      </form>
    </div>
  );
}
