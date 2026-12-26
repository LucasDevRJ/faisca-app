import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { RecordLinkPicker } from './record-link-picker';
import { formatShortRecordDate, recordTitlePreview, TYPE_LABEL } from './record-links-format';
import { RecordTypeIcon } from './record-type-icon';
import type { RecordLinkDraft } from './use-record-link-draft';

type Props = {
  draft: RecordLinkDraft;
  disabled?: boolean;
};

// Bloco único de "Registros relacionados" nos formulários de criação e edição.
// Usa o mesmo seletor das ligações (DEC-111) sem repetir botões em cada campo de texto.
export function RecordLinksField({ draft, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  function closePicker() {
    returnFocus.current = true;
    setOpen(false);
  }

  return (
    <section
      aria-label="Registros relacionados"
      className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface/60 p-3.5"
    >
      <div className="flex flex-col gap-0.5">
        <p className="font-medium text-text">
          Registros relacionados (opcional)
          {draft.items.length > 0 && <span className="font-normal text-muted"> · {draft.items.length}</span>}
        </p>
        <p className="text-sm text-muted">Relacione este registro a outros que tenham a ver.</p>
      </div>

      {draft.loading && <p className="text-sm text-muted">Carregando registros relacionados...</p>}

      {draft.loadError && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <span>Não foi possível carregar as ligações atuais.</span>
          <Button type="button" variant="secondary" onClick={draft.retry} disabled={disabled}>
            Tentar novamente
          </Button>
        </div>
      )}

      {draft.items.length > 0 && (
        <ul role="list" className="flex flex-col gap-2">
          {draft.items.map((item) => {
            const typeLabel = TYPE_LABEL[item.target.type];
            const preview = recordTitlePreview(item.target.title, 72);
            return (
              <li
                key={item.key}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg/60 py-1.5 pr-1.5 pl-3"
              >
                <div className="flex min-w-0 items-start gap-2">
                  <span className="mt-0.5 shrink-0 text-muted" aria-hidden="true">
                    <RecordTypeIcon type={item.target.type} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-muted">
                      {typeLabel} · {formatShortRecordDate(item.target.date)}
                    </p>
                    <p className="text-sm text-text [overflow-wrap:anywhere]">{preview}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => draft.remove(item)}
                  aria-label={`Retirar relação: ${typeLabel} — ${preview}`}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-text disabled:opacity-50"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <Button
          ref={triggerRef}
          type="button"
          variant="secondary"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          <span aria-hidden="true">＋ </span>Relacionar registro
        </Button>
      </div>

      {open &&
        createPortal(
          <Dialog title="Relacionar registro" onClose={closePicker}>
            <RecordLinkPicker
              type={draft.source.id ? draft.source.type : undefined}
              id={draft.source.id}
              date={draft.source.date}
              linkedKeys={draft.linkedKeys}
              busy={false}
              legend="Registro para relacionar"
              confirmLabel="Relacionar"
              onLink={(target) => {
                draft.add(target);
                closePicker();
              }}
              onCancel={closePicker}
            />
          </Dialog>,
          document.body,
        )}
    </section>
  );
}
