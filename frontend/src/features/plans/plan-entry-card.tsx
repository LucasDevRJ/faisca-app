import { useId, type ReactNode } from 'react';
import { ReadReceiptLine } from '../read-receipts/read-receipt-line';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { MentionedLongText } from '../record-links/mentioned-long-text';
import { formatDateTime } from '../links/link-format';
import { formatEntryTime } from './plan-labels';
import type { PlanEntry } from './plans-api';
import { RecordLinksPanel } from '../record-links/record-links-panel';
import { SessionPriorityToggle } from '../session-priorities/session-priorities';
import { recordAnchorId } from '../record-links/record-links-format';

// readOnly: visão da terapeuta. Sem botões e sempre com a hora do registro. showPlan: na visão
// "Para ler", que junta registros de vários planos, o nome do plano vem no topo.
type PlanEntryCardProps =
  | { entry: PlanEntry; onDelete: (entry: PlanEntry) => void; readOnly?: false; showPlan?: boolean }
  | { entry: PlanEntry; readOnly: true; footer?: ReactNode; showPlan?: boolean; patientId?: string };

// Editar e excluir só no dia em que foi registrado (DEC-094). Depois disso, o registro fica fixo e
// o backend responderia 409: esconder os botões é conforto, não segurança.
export function PlanEntryCard(props: PlanEntryCardProps) {
  const { entry } = props;
  const titleId = useId();
  const canChange = !props.readOnly && entry.editable;
  const linkPatientId = props.readOnly ? props.patientId : undefined;

  return (
    <article
      id={recordAnchorId(entry.id)}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 shadow-soft sm:p-4"
    >
      <h4 id={titleId} className="sr-only">
        Registro do plano {entry.planTitle}, {formatEntryTime(entry.entryTime)}
      </h4>
      {props.showPlan && <p className="font-semibold break-words">Plano: {entry.planTitle}</p>}
      <p className="text-sm font-medium text-muted first-letter:uppercase">{formatEntryTime(entry.entryTime)}</p>
      {/* As perguntas são a cópia de quando o registro foi feito (DEC-094). */}
      <dl className="flex flex-col gap-3">
        {entry.questions.map((question, index) => (
          <div key={index} className="flex flex-col gap-0.5">
            <dt className="text-sm font-medium text-muted break-words">{question}</dt>
            <dd>
              {entry.answers[index] ? (
                <MentionedLongText text={entry.answers[index]} field={`answer:${index}`} source={{ type: 'PLAN_ENTRY', id: entry.id, version: entry.updatedAt, readOnly: props.readOnly, patientId: props.readOnly ? props.patientId : undefined }} />
              ) : (
                <span className="text-muted italic">Sem resposta</span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {(props.readOnly || !entry.editable) && (
        <p className="text-sm text-muted">Registrado em {formatDateTime(entry.createdAt)}</p>
      )}

      {props.readOnly && props.footer}
      {/* Só na visão do paciente, e só se a profissional ativou (DEC-118). */}
      {!props.readOnly && <ReadReceiptLine type="PLAN_ENTRY" id={props.entry.id} />}

      {canChange && (
        <div className="flex gap-1">
          {/* Nome único para leitor de tela: num dia com vários registros, não fica "Editar, Editar". */}
          <Link to={`/planos/registros/${entry.id}/editar`} className={buttonClasses('ghost', 'px-3')}>
            Editar<span className="sr-only"> o registro {formatEntryTime(entry.entryTime)}</span>
          </Link>
          <Button variant="ghost" className="px-3" onClick={() => props.onDelete(entry)}>
            Excluir<span className="sr-only"> o registro {formatEntryTime(entry.entryTime)}</span>
          </Button>
        </div>
      )}
      {!props.readOnly && <SessionPriorityToggle type="PLAN_ENTRY" id={entry.id} />}
      {(!props.readOnly || linkPatientId) && <RecordLinksPanel type="PLAN_ENTRY" id={entry.id} date={entry.entryDate} readOnly={props.readOnly} patientId={linkPatientId} />}
    </article>
  );
}
