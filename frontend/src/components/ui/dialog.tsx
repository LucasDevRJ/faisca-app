import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';
import { Alert } from './alert';
import { Button } from './button';

type DialogProps = {
  id?: string;
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  // wide: no computador, janela larga e mais alta (ex.: a foto grande da Ação). No celular, igual.
  size?: 'default' | 'wide' | 'side';
};

const DESKTOP_SIZE = {
  default: { frame: 'sm:m-auto sm:w-[min(32rem,calc(100%-2rem))]', body: 'gap-5 max-h-[90dvh] overflow-y-auto pt-6 sm:max-h-[85dvh]', title: 'text-2xl' },
  wide: { frame: 'sm:m-auto sm:w-[min(64rem,calc(100%-2rem))]', body: 'gap-5 max-h-[90dvh] overflow-y-auto pt-6 sm:max-h-[94dvh] sm:gap-3', title: 'text-2xl sm:text-xl' },
  side: { frame: 'sm:my-auto sm:mr-4 sm:ml-auto sm:w-[min(30rem,calc(100%-2rem))]', body: 'gap-2 h-[min(44rem,94dvh)] overflow-y-auto pt-2 sm:h-[min(44rem,calc(100dvh-2rem))]', title: 'text-xl' },
} as const;

// <dialog> nativo em modo modal (DEC-029): o navegador cuida do foco preso dentro dele,
// do Esc para fechar e de deixar o resto da página inerte. Monte só enquanto estiver aberto.
// Sem padding embaixo: o rodapé com os botões (DialogFooter) fica grudado na base do painel.
export function Dialog({ id, title, description, onClose, children, size = 'default' }: DialogProps) {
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

  return (
    <dialog
      ref={ref}
      id={id}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Esc dispara "cancel" e depois "close": quem abriu decide fechar.
      onClose={onClose}
      // No celular, painel embaixo na largura toda. No computador, central ou lateral.
      // A rolagem fica no painel interno; o <dialog> nativo não ganha uma segunda barra.
      className={`mx-0 mt-auto mb-0 w-full max-w-full overflow-clip rounded-t-xl border border-border bg-surface p-0 text-text shadow-soft backdrop:bg-text/40 sm:rounded-xl ${DESKTOP_SIZE[size].frame}`}
    >
      <div className={`flex flex-col px-5 sm:px-6 ${DESKTOP_SIZE[size].body}`}>
        <header className={size === 'side' ? 'flex shrink-0 flex-col gap-1' : 'flex flex-col gap-1'}>
          <div className="flex items-center justify-between gap-2">
            <h2 id={titleId} className={`min-w-0 font-bold break-words ${DESKTOP_SIZE[size].title}`}>
              {title}
            </h2>
            {size === 'side' && <Button ref={closeRef} variant="ghost" className="shrink-0 px-3!" onClick={() => ref.current?.close()}>Fechar</Button>}
          </div>
          {description && (
            <div id={descriptionId} className="text-muted">
              {description}
            </div>
          )}
        </header>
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
  pending,
  onCancel,
}: {
  submitLabel: string;
  pending: boolean;
  onCancel: () => void;
}) {
  return (
    <DialogFooter>
      <Button variant="secondary" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" disabled={pending}>
        {pending ? 'Salvando…' : submitLabel}
      </Button>
    </DialogFooter>
  );
}
