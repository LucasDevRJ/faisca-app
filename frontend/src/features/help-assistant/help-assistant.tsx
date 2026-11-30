import { useId, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { TextAreaField } from '../../components/ui/text-field';
import { getApiError } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { askHelp, HELP_ASSISTANT_ENABLED } from './help-assistant-api';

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
          description="Oi, eu sou a Faísquinha! Posso ajudar você a usar o app, como ligar registros ou liberar uma área para sua psicóloga. Minhas respostas usam o guia do Faísca e trazem links para você conferir. Para questões sobre seu tratamento, converse com sua profissional."
          onClose={close}
        >
          <HelpAssistantForm onFollowSource={close} />
        </Dialog>
      )}
    </>
  );
}

function HelpAssistantForm({ onFollowSource }: { onFollowSource: () => void }) {
  const [question, setQuestion] = useState('');
  const [accepted, setAccepted] = useState(false);
  const mutation = useMutation({ mutationFn: askHelp, retry: false, gcTime: 0 });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!accepted || mutation.isPending || question.trim().length < 3 || question.trim().length > 500) return;
    mutation.reset();
    try {
      await mutation.mutateAsync(question.trim());
    } catch {
      // A mensagem aparece na própria seção. O texto fica fora dos logs.
    } finally {
      setAccepted(false);
    }
  }

  return (
    <div className="min-w-0 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
      <form onSubmit={submit} className="flex flex-col gap-4" aria-busy={mutation.isPending}>
        <TextAreaField label="Sua dúvida sobre o aplicativo" hint="Por exemplo, como ligar dois registros? Evite nomes, contatos e relatos pessoais." limit={500} value={question} onChange={(event) => { setQuestion(event.target.value); setAccepted(false); mutation.reset(); }} disabled={mutation.isPending} rows={3} />
        <p className="text-sm text-muted">Ao enviar, somente sua pergunta e trechos do guia são processados pela OpenAI. O Faísca guarda a contagem de uso e o aceite. O tratamento pelo provedor é explicado no <a href="/privacidade#ajuda-ia" target="_blank" rel="noreferrer" className="text-primary-text underline">aviso de privacidade (abre em outra aba)</a>.</p>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} disabled={mutation.isPending || question.trim().length < 3 || question.trim().length > 500} className="size-5 shrink-0 accent-primary" />
          <span>Li o aviso e autorizo enviar esta pergunta à OpenAI.</span>
        </label>
        <Button type="submit" disabled={!accepted || mutation.isPending || question.trim().length < 3 || question.trim().length > 500}>Enviar pergunta</Button>
        {mutation.isError && <p role="alert" className="break-words text-muted">{getApiError(mutation.error).message}</p>}
      </form>
      <p role="status" className="mt-3 text-sm text-muted">{mutation.isPending ? 'Consultando o guia…' : mutation.isSuccess ? 'Resposta disponível abaixo. Confira as fontes.' : 'Até 10 perguntas por dia. Tentativas com falha também contam.'}</p>
      {mutation.data && <div className="mt-5 min-w-0 border-t border-border pt-4">
        <h3 className="font-semibold">Orientações do guia encontradas com IA</h3>
        <p className="mt-2 whitespace-pre-wrap break-words">{mutation.data.answer}</p>
        {mutation.data.sources.length > 0 && <nav aria-label="Fontes da resposta" className="mt-3 flex flex-col items-start gap-1">
          {mutation.data.sources.map((source) => <Link key={source.href} to={source.href} onClick={onFollowSource} className="inline-flex min-h-11 items-center text-primary-text underline">{source.title}</Link>)}
        </nav>}
        <Button type="button" variant="ghost" onClick={() => { mutation.reset(); setQuestion(''); setAccepted(false); }}>Limpar pergunta e resposta</Button>
      </div>}
    </div>
  );
}
