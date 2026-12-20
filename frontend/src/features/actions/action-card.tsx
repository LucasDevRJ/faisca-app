import { useId, type ReactNode } from 'react';
import { ReadReceiptLine } from '../read-receipts/read-receipt-line';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { MentionedLongText } from '../record-links/mentioned-long-text';
import { formatDateTime } from '../links/link-format';
import { useAccessibility } from '../profile/use-profile';
import { ActionPhotos } from './action-photos';
import { ActionVideo } from './action-video';
import { ACTION_VIDEOS_ENABLED } from './action-video-api';
import { CATEGORY_TEXT, SCORE_TEXT } from './action-labels';
import type { Action } from './actions-api';
import { useActionCorrectionOpen } from './use-actions';
import { RecordLinksPanel } from '../record-links/record-links-panel';
import { SessionPriorityToggle } from '../session-priorities/session-priorities';
import { recordAnchorId } from '../record-links/record-links-format';

const STATUS_LABEL: Record<Action['status'], string> = {
  PLANEJADA: 'Planejada',
  AVALIADA: 'Feita',
  NAO_REALIZADA: 'Não deu desta vez',
};

export type ActionCardAction = 'evaluate' | 'notDone' | 'delete';

// readOnly: visão da terapeuta. Sem botões e com a hora em que o registro foi feito; patientId
// monta o endereço das fotos pelo vínculo.
type ActionCardProps =
  | { action: Action; today: string; onAction: (kind: ActionCardAction, action: Action) => void; readOnly?: false }
  | { action: Action; readOnly: true; patientId: string; footer?: ReactNode };

// A expectativa ao lado do resultado (DEC-052): "Esperava 3 · Prazer 7 · Realização 6". Só os
// números, sem julgamento: comparar o que se esperava com o que aconteceu é o centro da Ação.
export function ActionCard(props: ActionCardProps) {
  const { action } = props;
  const { directLanguage } = useAccessibility();
  const titleId = useId();
  const planned = action.status === 'PLANEJADA';
  const correctionOpen = useActionCorrectionOpen(!props.readOnly && action.status === 'AVALIADA' ? action.evaluationEditableUntil : null);
  const dayArrived = !props.readOnly && action.actionDate <= props.today;
  const statusLabel =
    action.status === 'NAO_REALIZADA' && directLanguage ? 'Não realizada' : STATUS_LABEL[action.status];

  const scores = (['expectation', 'pleasure', 'achievement'] as const)
    .filter((key) => action[key] !== null)
    .map((key) => ({ key, label: SCORE_TEXT[key].short, value: action[key] as number }));

  return (
    <article
      id={recordAnchorId(action.id)}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 shadow-soft sm:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h4 id={titleId} className="text-lg font-semibold break-words">
            {action.name}
          </h4>
          <span className="self-start rounded-full border border-border px-2 py-0.5 text-sm text-muted">
            {CATEGORY_TEXT[action.category].label}
          </span>
        </div>
        <span className="rounded-sm bg-bg px-2 py-0.5 text-sm text-muted">{statusLabel}</span>
      </div>

      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {scores.map((score) => (
          <div key={score.key} className="flex gap-1.5">
            <dt className="text-muted">{score.label}</dt>
            <dd className="font-semibold tabular-nums">{score.value}</dd>
          </div>
        ))}
      </dl>

      {/* Até 5000 caracteres (DEC-067): texto longo abre recolhido, com "Ver mais". */}
      {action.observation && (
        <div className="text-muted">
          <MentionedLongText text={action.observation} field="observation" source={{ type: 'ACTION', id: action.id, version: action.updatedAt, readOnly: props.readOnly, patientId: props.readOnly ? props.patientId : undefined }} />
        </div>
      )}

      <ActionPhotos
        action={action}
        viewer={props.readOnly ? { kind: 'therapist', patientId: props.patientId } : { kind: 'patient' }}
      />
      {ACTION_VIDEOS_ENABLED && action.status === 'AVALIADA' && (
        <ActionVideo actionId={action.id} patientId={props.readOnly ? props.patientId : undefined}
          canChange={!props.readOnly && action.photosOpen} />
      )}

      {props.readOnly && <p className="text-sm text-muted">Registrado em {formatDateTime(action.createdAt)}</p>}
      {props.readOnly && props.footer}
      {/* Só na visão do paciente, e só se a profissional ativou (DEC-118). */}
      {!props.readOnly && <ReadReceiptLine type="ACTION" id={props.action.id} />}

      {!props.readOnly && planned && (
        <div className="flex flex-col gap-2">
          {/* Contar como foi, só a partir do dia da ação (DEC-051). */}
          {dayArrived && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button className="col-span-2 sm:col-auto" onClick={() => props.onAction('evaluate', action)}>
                {directLanguage ? 'Avaliar ação' : 'Conta como foi?'}
              </Button>
              <Button variant="secondary" className="col-span-2 sm:col-auto" onClick={() => props.onAction('notDone', action)}>
                {directLanguage ? 'Não realizada' : 'Não deu desta vez'}
              </Button>
            </div>
          )}
          <div className="flex gap-1">
            <Link
              to={`/acao/${action.id}/editar`}
              className={buttonClasses('ghost', 'px-3!')}
              aria-label={`Editar ${action.name}`}
            >
              Editar
            </Link>
            <Button variant="ghost" className="px-3!" onClick={() => props.onAction('delete', action)}>
              Excluir
            </Button>
          </div>
        </div>
      )}
      {correctionOpen && (
        <Link to={`/acao/${action.id}/editar`} className="inline-flex min-h-11 self-start items-center rounded-md px-3 font-medium text-primary-text hover:bg-bg"
          aria-label={`Corrigir ação: ${action.name}`}>Corrigir ação</Link>
      )}
      {!props.readOnly && <SessionPriorityToggle type="ACTION" id={action.id} />}
      {(!props.readOnly || props.patientId) && <RecordLinksPanel type="ACTION" id={action.id} date={action.actionDate} readOnly={props.readOnly} patientId={props.readOnly ? props.patientId : undefined} />}
    </article>
  );
}
