import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { fieldClasses } from '../../components/ui/field-styles';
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
          title="Faísquinha, assistente de IA"
          description="Ajuda sobre o app com fontes do guia do Faísca. Para questões de tratamento, converse com sua profissional."
          onClose={close}
        >
          <HelpAssistantChat onFollowSource={close} />
        </Dialog>
      )}
    </>
  );
}

const suggestions = [
  { label: 'Ligar registros', question: 'Como ligo dois registros?' },
  { label: 'Ciclo da consulta', question: 'Como funciona o ciclo da consulta?' },
];

type Turn = { question: string; reply?: { answer: HelpAnswer } | { error: string } };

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
    <div className="-mx-5 flex min-h-0 flex-1 flex-col sm:-mx-6">
      <div ref={log} role="log" aria-label="Conversa com a Faísquinha" className="min-h-24 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-bg px-4 py-3 sm:px-5">
        <p className="max-w-[92%] rounded-xl rounded-bl-sm border border-border bg-surface px-3 py-2 text-sm">
          Oi, eu sou a Faísquinha! Posso ajudar você a usar o Faísca com orientações do guia. O que você quer saber?
        </p>
        {turns.map(({ question: sent, reply }, index) => (
          <div key={index} className="space-y-2">
            <div className="ml-auto w-fit max-w-[92%] rounded-xl rounded-br-sm bg-primary/15 px-3 py-2">
              <p className="text-sm font-semibold">Você</p>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{sent}</p>
            </div>
            <div className="w-fit max-w-[92%] rounded-xl rounded-bl-sm border border-border bg-surface px-3 py-2">
              <p className="text-sm font-semibold">Faísquinha</p>
              {!reply ? (
                <p className="text-sm text-muted">Consultando o guia…</p>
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
      <form onSubmit={submit} className="shrink-0 space-y-2 border-t border-border bg-surface px-4 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          {suggestions.map(({ label, question: suggested }) => (
            <Button key={label} variant="secondary" className="rounded-full! px-3! text-sm" disabled={mutation.isPending} onClick={() => {
              setQuestion(suggested);
              input.current?.focus();
            }}>{label}</Button>
          ))}
          {turns.length > 0 && (
            <Button variant="ghost" className="ml-auto px-2! text-sm" disabled={mutation.isPending} onClick={() => {
              setTurns([]);
              setQuestion('');
              input.current?.focus();
            }}>Limpar conversa</Button>
          )}
        </div>
        <p id={privacyId} className="text-sm text-muted">
          Ao autorizar, você envia esta pergunta e trechos do guia à OpenAI. Evite dados pessoais.{' '}
          <a href="/privacidade#ajuda-ia" target="_blank" rel="noreferrer" className="text-primary-text underline">Aviso de privacidade (abre em outra aba)</a>.
        </p>
        <div className="flex items-end gap-2">
          <textarea
            ref={input}
            aria-label="Sua dúvida sobre o aplicativo"
            aria-describedby={`${privacyId} ${limitId}`}
            aria-invalid={length > 500 || undefined}
            className={`min-h-11 min-w-0 resize-none py-2 ${fieldClasses}`}
            rows={2}
            placeholder="Escreva sua pergunta"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <Button type="submit" className="shrink-0 px-3! text-sm" disabled={mutation.isPending || length < 3 || length > 500}>Autorizar e enviar</Button>
        </div>
        <p id={limitId} role="status" className="text-sm text-muted">{length > 500 ? 'A pergunta pode ter até 500 caracteres.' : 'Até 10 perguntas por dia. Tentativas com falha também contam.'}</p>
      </form>
    </div>
  );
}
