import { useContext, useEffect, useRef, useState } from 'react';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { getApiError } from '../auth/auth-api';
import { isPending, type ReadInfo, type ReadItem, type ReadType } from './read-marks-api';
import { formatReadAt } from './read-format';
import { useReadMarks } from './use-therapist';
import { MAX_SELECTED_READ_ITEMS, readItemKey, ReadSelectionContext } from './read-selection-context';

// "Lido" da terapeuta (DEC-057, DEC-058). Só aparece na visão da terapeuta, no rodapé do cartão.
// Nunca marca sozinho: só pelo botão.

// `label` (a situação ou o nome) completa o nome do botão para leitor de tela (aria-label, como o
// "Editar" do cartão de Ação): numa lista, vários "Marcar como lido" iguais não dizem de qual é cada um.
type ReadControlProps = {
  patientId: string;
  type: ReadType;
  record: { id: string } & ReadInfo;
  label: string;
  // O selo de "atualizado" com outro texto (ex.: a atividade destacada de novo, DEC-147).
  updatedLabel?: string;
};

// O estilo de desabilitado do Button só reage a `disabled`; aqui, o envio aparece também com aria-disabled.
const pendingLook = 'aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

// Situação é texto livre (até 5000 caracteres): no nome do botão, só o começo.
function shortLabel(label: string): string {
  return label.length > 60 ? `${label.slice(0, 60).trimEnd()}…` : label;
}

export function ReadControl({ patientId, type, record, label, updatedLabel }: ReadControlProps) {
  const { mark, unmark } = useReadMarks(patientId);
  const selecting = useContext(ReadSelectionContext) !== null;
  const name = shortLabel(label);
  const items: ReadItem[] = [{ type, id: record.id }];
  const busy = mark.isPending || unmark.isPending;
  const failed = mark.isError || unmark.isError;

  if (selecting && record.readStatus === 'NAO_LIDO') return null;

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {record.readStatus === 'ATUALIZADO' && (
          <span className="rounded-full border border-accent bg-accent/10 px-2 py-0.5 text-sm font-medium text-accent-text">
            {updatedLabel ?? 'Atualizado depois que você leu'}
          </span>
        )}
        {record.readStatus === 'LIDO' && record.readAt && (
          <span className="text-sm text-muted">{formatReadAt(record.readAt)}</span>
        )}
        {!selecting && (isPending(record) ? (
          // aria-disabled, e não disabled: desabilitar o botão com foco joga o foco para o começo da página.
          <Button variant="secondary" className={pendingLook} aria-label={`Marcar como lido: ${name}`}
            aria-disabled={busy}
            onClick={() => !busy && mark.mutate(items)}
          >
            Marcar como lido
          </Button>
        ) : (
          <Button variant="ghost" className={`px-3 ${pendingLook}`} aria-label={`Marcar como não lido: ${name}`}
            aria-disabled={busy}
            onClick={() => !busy && unmark.mutate(items)}
          >
            Marcar como não lido
          </Button>
        ))}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-accent-text">
          Não deu para registrar agora. Tente de novo em instantes.
        </p>
      )}
    </div>
  );
}

export function ReadSelectionCheckbox({ item, label }: { item: ReadItem; label: string }) {
  const selection = useContext(ReadSelectionContext);
  if (!selection) return null;
  const checked = selection.selected.has(readItemKey(item));
  return (
    <label className="flex min-h-11 shrink-0 items-center gap-2 px-1 text-sm font-medium text-text">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-primary"
        aria-label={`Selecionar: ${shortLabel(label)}`}
        checked={checked}
        disabled={!checked && selection.selected.size >= MAX_SELECTED_READ_ITEMS}
        onChange={() => selection.toggle(item)}
      />
      Selecionar
    </label>
  );
}

// "Marcar todos como lidos": marca exatamente a lista aberta, depois de confirmar. Some quando
// não há nada para ler.
export function MarkAllRead({ patientId, items, remainingOnly = false, selectedOnly = false, filterLabel, onMarked }: {
  patientId: string;
  items: ReadItem[];
  remainingOnly?: boolean;
  selectedOnly?: boolean;
  filterLabel?: string;
  onMarked?: () => void;
}) {
  const { mark } = useReadMarks(patientId);
  const [open, setOpen] = useState(false);
  const [requested, setRequested] = useState<ReadItem[]>([]);
  const [done, setDone] = useState<number | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const count = items.length;
  const requestedKeys = new Set(requested.map(readItemKey));
  const selectionChanged = selectedOnly && (count !== requested.length || items.some((item) => !requestedKeys.has(readItemKey(item))));

  // Depois de marcar, a lista recarrega sem o botão (e o diálogo) que tinha o foco: ele vai para o
  // status, que diz o que aconteceu, e não para o começo da página.
  useEffect(() => {
    if (done && (!document.activeElement || document.activeElement === document.body)) {
      statusRef.current?.focus();
    }
  }, [done, count]);

  return (
    <>
      {/* Sempre montado (e só visualmente escondido quando vazio): leitor de tela só anuncia
          mudança numa região que já existia na árvore de acessibilidade. */}
      <p ref={statusRef} role="status" tabIndex={-1} className="text-sm text-muted empty:sr-only focus:outline-none">
        {done ? (done === 1 ? '1 registro marcado como lido.' : `${done} registros marcados como lidos.`) : null}
      </p>
      {(count > 0 || selectedOnly) && (
        <>
          <Button variant={selectedOnly ? 'primary' : 'secondary'} className={`self-start max-w-full whitespace-normal ${selectedOnly ? 'w-full sm:w-auto' : ''}`} disabled={count === 0 || mark.isPending} onClick={() => { mark.reset(); setRequested(items); setOpen(true); }}>
            {selectedOnly
              ? 'Marcar selecionados como lidos'
              : filterLabel
                ? `Marcar ${filterLabel} como lidos`
                : remainingOnly
                  ? 'Marcar demais como lidos'
                  : 'Marcar todos como lidos'}{' '}
            ({count})
          </Button>
          {open && (
            <Dialog
              title={
                !selectedOnly && filterLabel
                  ? count === 1
                    ? `Marcar 1 registro de ${filterLabel} como lido?`
                    : `Marcar ${count} registros de ${filterLabel} como lidos?`
                  : count === 1
                    ? 'Marcar 1 registro como lido?'
                    : `Marcar ${count} registros como lidos?`
              }
              description={
                !selectedOnly && filterLabel
                  ? 'Os outros tipos continuam pendentes em "Para ler". Depois, dá para desfazer em cada registro.'
                  : 'Depois, dá para desfazer em cada registro.'
              }
              preventClose={mark.isPending}
              onClose={() => { if (!mark.isPending) setOpen(false); }}
            >
              {mark.isError && <Alert tone="attention">{getApiError(mark.error).message}</Alert>}
              {selectionChanged && !mark.isPending && <Alert tone="attention">A seleção mudou. Cancele e confira os registros disponíveis antes de confirmar.</Alert>}
              <DialogFooter>
                <Button variant="secondary" disabled={mark.isPending} onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  className={pendingLook}
                  aria-disabled={mark.isPending}
                  disabled={!mark.isPending && (count === 0 || selectionChanged)}
                  onClick={() => {
                    if (mark.isPending) return;
                    mark.mutate(items, {
                      onSuccess: () => {
                        setDone(count);
                        setOpen(false);
                        onMarked?.();
                      },
                    });
                  }}
                >
                  {mark.isPending ? 'Marcando…' : 'Marcar como lidos'}
                </Button>
              </DialogFooter>
            </Dialog>
          )}
        </>
      )}
    </>
  );
}
