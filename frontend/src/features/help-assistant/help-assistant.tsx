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
// Por tema, três de cada vez, para o painel não empurrar a conversa para baixo no celular (DEC-165).
// Cada pergunta tem resposta numa seção do guia público.
const suggestionThemes = [
  { title: 'Conhecer o Faísca', questions: ['O que é o Faísca?', 'Como o Faísca me ajuda na terapia?', 'O que posso fazer no app?'] },
  { title: 'Registrar', questions: ['Como registro um pensamento?', 'Como planejo uma atividade?', 'Como fica um registro de Tensão preenchido?'] },
  { title: 'Consultas e profissional', questions: ['Como funciona o ciclo da consulta?', 'Como marco um assunto para a próxima sessão?', 'Como escolho o que minha profissional vê?'] },
  { title: 'Organizar', questions: ['Como ligo dois registros?', 'Como busco um registro antigo?', 'Como uso Meus Planos?'] },
  { title: 'Conta e celular', questions: ['Como instalo no celular?', 'Esqueci minha senha', 'Como ativo a verificação em duas etapas?'] },
] as const;

type Turn = { question: string; reply?: { answer: HelpAnswer } | { error: string } };

const assistantBubble = 'w-fit max-w-[92%] rounded-xl rounded-bl-sm border border-border bg-surface px-3 py-2';

function HelpAssistantChat({ onFollowSource }: { onFollowSource: () => void }) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [themeTitle, setThemeTitle] = useState<string>(suggestionThemes[0].title);
  const theme = suggestionThemes.find(({ title }) => title === themeTitle) ?? suggestionThemes[0];
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const sending = useRef(false);
  const privacyId = useId();
  const limitId = useId();
  const mutation = useMutation({ mutationFn: askHelp, retry: false, gcTime: 0 });
  const length = question.trim().length;

  useEffect(() => {
    if (log.current) log.current.scrollTop = turns.length > 0 ? log.current.scrollHeight : 0;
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
        {/* Boas-vindas e atalhos ficam fora do anúncio da conversa: trocar de tema não é mensagem nova. */}
        <div className="space-y-2" aria-live="off">
          <p className={`${assistantBubble} text-sm`}>
            Oi! Eu sou a Faísquinha. Posso explicar o que é o Faísca, para que ele serve e o que dá para fazer no app.
            Também tiro dúvidas sobre como usar as funções, com base no guia. Para dúvidas sobre seu tratamento, converse com sua profissional.
          </p>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-medium">Sobre o que é a sua dúvida?</legend>
            <div className="flex flex-wrap gap-2">
              {suggestionThemes.map(({ title }) => (
                <button
                  key={title}
                  type="button"
                  aria-pressed={title === theme.title}
                  onClick={() => setThemeTitle(title)}
                  className={`min-h-11 rounded-2xl border px-3 text-sm ${title === theme.title ? 'border-primary bg-primary/15 font-medium text-text' : 'border-field-border text-muted hover:bg-surface'}`}
                >
                  {/* Marca além da cor, para quem não distingue o realce. */}
                  {title === theme.title && <span aria-hidden="true">✓ </span>}
                  {title}
                </button>
              ))}
            </div>
          </fieldset>
          <div role="group" aria-label={theme.title} className="flex flex-wrap gap-2">
            {theme.questions.map((suggested) => (
              <Button key={suggested} variant="secondary" className="max-w-full rounded-2xl! border-field-border px-3! text-left text-sm whitespace-normal" disabled={mutation.isPending} onClick={() => {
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
      {/* Aviso de envio sempre visível antes do envio (DEC-145). */}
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
        <textarea
          ref={input}
          aria-label="Sua dúvida sobre o aplicativo"
          aria-describedby={`${privacyId} ${limitId}`}
          aria-invalid={length > 500 || undefined}
          className={`block min-h-11 resize-none py-2 ${fieldClasses}`}
          rows={2}
          placeholder="Escreva sua pergunta"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        {/* Embaixo do campo: "Limpar conversa" à esquerda e o envio à direita, como nos formulários. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {turns.length > 0 && (
            <Button variant="ghost" className="px-2! text-sm hover:bg-bg" disabled={mutation.isPending} onClick={() => {
              setTurns([]);
              setQuestion('');
              setThemeTitle(suggestionThemes[0].title);
              input.current?.focus();
            }}>Limpar conversa</Button>
          )}
          <Button type="submit" className="ml-auto shrink-0 px-4! text-sm" disabled={mutation.isPending || length < 3 || length > 500}>Autorizar e enviar</Button>
        </div>
        {/* O limite diário continua no servidor, mas não aparece mais aqui (DEC-151). A região fica
            sempre no DOM, escondida quando vazia, para o leitor de tela anunciar o aviso dos 500 caracteres. */}
        <p id={limitId} role="status" className={length > 500 ? 'text-sm text-muted' : 'sr-only'}>{length > 500 ? 'A pergunta pode ter até 500 caracteres.' : ''}</p>
      </form>
    </div>
  );
}
