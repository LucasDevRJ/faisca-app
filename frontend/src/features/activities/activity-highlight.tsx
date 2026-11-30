import { useRef, useState } from 'react';
import { Button } from '../../components/ui/button';
import { useLinkStatus } from '../links/use-links';
import { ReadReceiptLine } from '../read-receipts/read-receipt-line';
import { receiptsOf, useReadReceipts } from '../read-receipts/use-read-receipts';
import type { Activity } from './activities-api';
import { useSetActivityHighlight } from './use-activities';

// Destacar para a profissional (DEC-147). As profissionais já veem todas as atividades na aba delas;
// o destaque só põe esta também no "Para ler". Vale em qualquer estado e não muda a atividade.

// O estilo de desabilitado do Button só reage a `disabled`; aqui, o envio aparece com aria-disabled,
// para o botão com foco não jogar o foco para o começo da página.
const pendingLook = 'aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

export function StarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </svg>
  );
}

export function ActivityHighlight({ activity }: { activity: Activity }) {
  const links = useLinkStatus();
  const receipts = useReadReceipts();
  const highlight = useSetActivityHighlight();
  const [message, setMessage] = useState('');
  const mainButton = useRef<HTMLButtonElement>(null);
  // Quantas profissionais veem as atividades: sem nenhuma, destacar não leva a lugar nenhum.
  const readers = (links.data?.links ?? []).filter((link) => link.sharedAreas.includes('ACTIVITIES')).length;
  const highlighted = activity.readRequestedAt !== null;
  // "Destacar de novo" só quando o paciente vê que ela já leu (DEC-117): sem o "Lido", ele não saberia.
  const read = highlighted && receiptsOf(receipts.data, 'ACTIVITY', activity.id).length > 0;
  const busy = highlight.isPending;

  // A destacada continua com o "Tirar destaque", mesmo que nenhuma profissional veja mais as atividades.
  const hidden = !highlighted && readers === 0;

  function save(next: boolean, again = false) {
    if (busy) return;
    setMessage('');
    highlight.mutate(
      { id: activity.id, highlighted: next },
      {
        onSuccess: () => {
          if (!next) setMessage('Destaque tirado.');
          else if (again) setMessage('Destacada de novo.');
          else setMessage(`Destacada. ${readers > 1 ? 'Elas vão' : 'Ela vai'} ver esta atividade em Para ler.`);
          // "Destacar de novo" some depois do clique: o foco volta para o botão principal.
          if (again) mainButton.current?.focus();
        },
      },
    );
  }

  // Sempre montado, mesmo sem o botão: o leitor de tela só anuncia mudança numa região que já existia,
  // e o "Destaque tirado." não pode sumir junto com o botão (revisor-telas).
  const status = (
    <p role="status" className="text-sm text-muted empty:sr-only">
      {message}
    </p>
  );
  if (hidden) return status;

  return (
    <div className="flex flex-col gap-2">
      {highlighted && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-sm font-medium text-primary-text">
            <StarIcon />
            Destacada
          </span>
          <ReadReceiptLine type="ACTIVITY" id={activity.id} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          ref={mainButton}
          variant={highlighted ? 'ghost' : 'secondary'}
          className={`text-center ${highlighted ? 'px-3' : ''} ${pendingLook}`}
          aria-label={highlighted ? `Tirar destaque: ${activity.name}` : `Destacar para a profissional: ${activity.name}`}
          aria-disabled={busy}
          onClick={() => save(!highlighted)}
        >
          {highlighted ? 'Tirar destaque' : 'Destacar para a profissional'}
        </Button>
        {read && (
          <Button
            variant="secondary"
            className={pendingLook}
            aria-label={`Destacar de novo: ${activity.name}`}
            aria-disabled={busy}
            onClick={() => save(true, true)}
          >
            Destacar de novo
          </Button>
        )}
      </div>
      {status}
      {highlight.isError && (
        <p role="alert" className="text-sm text-accent-text">
          Não deu para salvar o destaque agora. Tente de novo em instantes.
        </p>
      )}
    </div>
  );
}
