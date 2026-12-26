import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';
import { Alert } from './alert';
import { Button } from './button';

type DialogProps = {
  id?: string;
  title: string;
  description?: ReactNode;
  onClose: () => void;
  // Durante uma gravação, impede fechar pelo Esc até o pedido terminar.
  preventClose?: boolean;
  // Com algo não salvo (DEC-191), o Esc não fecha a janela: só chama o onClose, que pergunta antes.
  unsaved?: boolean;
  children: ReactNode;
  // wide: no computador, janela larga e mais alta (ex.: a foto grande da Ação). No celular, igual.
  // side: painel encostado na borda direita, de cima a baixo, com cabeçalho enxuto e "×" (Faísquinha).
  size?: 'default' | 'wide' | 'side';
  // Só no side: ícone decorativo ao lado do título.
  icon?: ReactNode;
};

const DESKTOP_SIZE = {
  default: { frame: 'sm:m-auto sm:w-[min(32rem,calc(100%-2rem))] sm:rounded-xl', body: 'gap-5 max-h-[90dvh] overflow-y-auto px-5 pt-6 sm:max-h-[85dvh] sm:px-6', title: 'text-2xl' },
  wide: { frame: 'sm:m-auto sm:w-[min(64rem,calc(100%-2rem))] sm:rounded-xl', body: 'gap-5 max-h-[90dvh] overflow-y-auto px-5 pt-6 sm:max-h-[94dvh] sm:gap-3 sm:px-6', title: 'text-2xl sm:text-xl' },
  // A borda direita do painel é a da tela: sem canto arredondado nem borda desse lado.
  side: { frame: 'sm:my-0 sm:mr-0 sm:ml-auto sm:h-dvh sm:max-h-dvh sm:w-[min(28rem,calc(100%-2rem))] sm:rounded-tr-none sm:rounded-l-xl sm:border-y-0 sm:border-r-0', body: 'h-[min(44rem,94dvh)] overflow-y-auto sm:h-full', title: 'text-lg' },
} as const;

// <dialog> nativo em modo modal (DEC-029): o navegador cuida do foco preso dentro dele,
// do Esc para fechar e de deixar o resto da página inerte. Monte só enquanto estiver aberto.
// Sem padding embaixo: o rodapé com os botões (DialogFooter) fica grudado na base do painel.
export function Dialog({ id, title, description, onClose, preventClose = false, unsaved = false, children, size = 'default', icon }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  // Sem close() na limpeza: sair do DOM já tira o dialog do modo modal. E, no StrictMode
  // (dev), o close() da montagem de teste dispararia um "close" atrasado que fecharia o
  // dialog logo depois de abrir.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      closeRef.current?.focus();
    }
  }, []);

  // Com algo não salvo, o Esc é nosso. Pelo caminho nativo, o Chrome só deixa cancelar o primeiro: no
  // seguinte, fecharia a pergunta e esta janela juntas. O último <dialog> aberto é o que está na frente.
  useEffect(() => {
    if (!unsaved || preventClose) return;
    const askOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      if ([...document.querySelectorAll('dialog[open]')].at(-1) !== ref.current) return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', askOnEscape);
    return () => document.removeEventListener('keydown', askOnEscape);
  }, [unsaved, preventClose, onClose]);

  return (
    <dialog
      ref={ref}
      // "none": nem o Voltar do Android fecha a janela; ele vira uma saída da página, que pergunta.
      {...(unsaved && { closedby: 'none' })}
      id={id}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Esc dispara "cancel" e depois "close": quem abriu decide fechar.
      // No React, estes dois eventos sobem de uma janela aberta por dentro (ex.: Relacionar registro):
      // cada janela só trata os próprios.
      onClose={(event) => {
        if (event.target !== event.currentTarget) return;
        // Navegador que fechou à força: a janela reabre por baixo da pergunta.
        if (unsaved) ref.current?.showModal();
        onClose();
      }}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        if (preventClose || unsaved) event.preventDefault();
        if (unsaved && !preventClose) onClose();
      }}
      // No celular, painel embaixo na largura toda. No computador, central ou lateral.
      // A rolagem fica no painel interno; o <dialog> nativo não ganha uma segunda barra.
      className={`mx-0 mt-auto mb-0 w-full max-w-full overflow-clip rounded-t-xl border border-border bg-surface p-0 text-text shadow-soft backdrop:bg-text/40 ${DESKTOP_SIZE[size].frame}`}
    >
      <div className={`flex flex-col ${DESKTOP_SIZE[size].body}`}>
        {size === 'side' ? (
          <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
            {icon && (
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                {icon}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className={`font-bold break-words ${DESKTOP_SIZE.side.title}`}>{title}</h2>
              {description && <div id={descriptionId} className="text-sm text-muted">{description}</div>}
            </div>
            <Button ref={closeRef} variant="ghost" aria-label="Fechar" className="size-11 shrink-0 rounded-full! px-0! hover:bg-bg" disabled={preventClose} onClick={() => ref.current?.close()}>
              <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </Button>
          </header>
        ) : (
          <header className="flex flex-col gap-1">
            <h2 id={titleId} className={`min-w-0 font-bold break-words ${DESKTOP_SIZE[size].title}`}>
              {title}
            </h2>
            {description && (
              <div id={descriptionId} className="text-muted">
                {description}
              </div>
            )}
          </header>
        )}
        {children}
      </div>
    </dialog>
  );
}

// Botões do dialog, sempre visíveis: ficam grudados na base enquanto o formulário rola.
export function DialogFooter({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-auto grid grid-cols-2 gap-3 border-t border-border bg-surface px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:-mx-6 sm:flex sm:flex-wrap sm:justify-end sm:px-6 sm:pb-6">
      {children}
    </div>
  );
}

// Formulário padrão de um dialog: erro da API no topo e os campos em coluna.
export function DialogForm({
  onSubmit,
  error,
  children,
}: {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  error: string | null;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {error && <Alert tone="attention">{error}</Alert>}
      {children}
    </form>
  );
}

// Cancelar e o botão de envio, no rodapé fixo.
export function DialogActions({
  submitLabel,
  pendingLabel = 'Salvando…',
  pending,
  onCancel,
}: {
  submitLabel: string;
  pendingLabel?: string;
  pending: boolean;
  onCancel: () => void;
}) {
  return (
    <DialogFooter>
      <Button variant="secondary" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </DialogFooter>
  );
}
