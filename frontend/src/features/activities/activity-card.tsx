import { useId, useState } from 'react';
import { Button } from '../../components/ui/button';
import { MentionedLongText } from '../record-links/mentioned-long-text';
import { formatDateTime } from '../links/link-format';
import { useAccessibility } from '../profile/use-profile';
import { isFinal, type Activity } from './activities-api';
import { ActivityPhotos } from './activity-photos';
import { ActionVideo } from '../actions/action-video';
import { ACTIVITY_VIDEOS_ENABLED } from '../actions/action-video-api';
import { RecordAttachment } from '../record-attachments/record-attachments';
import { useSession } from '../auth/use-session';
import { PrivacyConsentGate } from '../auth/privacy-consent';
import { Dialog } from '../../components/ui/dialog';
import { SCORE_TEXT, STATUS_LABEL } from './activity-labels';
import { RecordLinksPanel } from '../record-links/record-links-panel';
import { SessionPriorityToggle } from '../session-priorities/session-priorities';
import { recordAnchorId } from '../record-links/record-links-format';
import { ReadControl } from '../therapist/read-control';
import { formatAlternativeDeadline } from '../thought-records/thought-record-labels';
import { ActivityHighlight, StarIcon } from './activity-highlight';

// Botão de meia largura na grade do celular: texto menor e sem quebra, para caber em 360px.
const HALF_WIDTH = 'px-2 text-sm whitespace-nowrap sm:px-5 sm:text-base';

export type ActivityAction = 'start' | 'complete' | 'notDone' | 'edit' | 'delete';

// readOnly: visão da terapeuta (DEC-033). Sem botões e com a hora em que o registro foi feito,
// porque a SPEC mostra à terapeuta as duas datas (a do dia vem no título do dia). O patientId monta
// o endereço das fotos pelo vínculo (DEC-104).
type ActivityCardProps =
  | {
      activity: Activity;
      today: string;
      onAction: (action: ActivityAction, activity: Activity) => void;
      readOnly?: false;
    }
  | {
      activity: Activity;
      readOnly: true;
      patientId: string;
      showVideo?: boolean;
      // Primeiro nome do paciente, para a etiqueta "Ana destacou para você" (DEC-147): o nome evita
      // escolher entre "pelo" e "pela paciente".
      patientFirstName?: string;
    };

// Os botões seguem o estado (tabela da SPEC). Registro final não tem ações: ele é imutável
// e o backend responderia 409. Esconder os botões é conforto, não segurança.
export function ActivityCard(props: ActivityCardProps) {
  const { activity } = props;
  const { directLanguage, noTimePressure } = useAccessibility();
  const { data: user } = useSession();
  const [galleryConsentOpen, setGalleryConsentOpen] = useState(false);
  const galleryAccepted = user?.privacyAreas.activityAttachmentMetadata === true;
  const titleId = useId();
  const final = isFinal(activity.status);
  // Concluir ou marcar "não aconteceu" só a partir do dia da atividade (DEC-028).
  const dayArrived = !props.readOnly && activity.activityDate <= props.today;

  // Destacada pelo paciente, vista pela profissional (DEC-147): etiqueta no alto e o "Lido" no rodapé.
  const highlightedForMe = props.readOnly && activity.readRequestedAt !== null && Boolean(activity.readStatus);
  // Destacada de novo depois da leitura: o selo diz isso, e não "atualizado".
  const highlightedAgain =
    highlightedForMe && activity.readAt !== null && activity.readAt !== undefined && activity.readRequestedAt! > activity.readAt;

  const scores = (['wantBefore', 'pleasure', 'achievement'] as const)
    .filter((key) => activity[key] !== null)
    .map((key) => ({ key, label: SCORE_TEXT[key].label, value: activity[key] as number }));

  return (
    <article
      id={recordAnchorId(activity.id)}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 shadow-soft sm:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 id={titleId} className="text-lg font-semibold break-words">
          {activity.name}
        </h4>
        <span className="rounded-sm bg-bg px-2 py-0.5 text-sm text-muted">{STATUS_LABEL[activity.status]}</span>
      </div>

      {highlightedForMe && (
        <span className="inline-flex max-w-full items-center gap-1 self-start rounded-full bg-primary/15 px-2.5 py-0.5 text-sm font-medium text-primary-text">
          <StarIcon />
          {/* min-w-0 e break-words: um nome longo e sem espaço quebra dentro da pílula, sem estourar. */}
          <span className="min-w-0 break-words">
            {props.patientFirstName ? `${props.patientFirstName} destacou para você` : 'Destacada para você'}
          </span>
        </span>
      )}

      {scores.length > 0 && (
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {scores.map((score) => (
            <div key={score.key} className="flex gap-1.5">
              <dt className="text-muted">{score.label}</dt>
              <dd className="font-semibold tabular-nums">{score.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {/* Até 5000 caracteres (DEC-067): texto longo abre recolhido, com "Ver mais". */}
      {activity.observation && (
        <div className="text-muted">
          <MentionedLongText text={activity.observation} field="observation" source={{ type: 'ACTIVITY', id: activity.id, version: activity.updatedAt, readOnly: props.readOnly, patientId: props.readOnly ? props.patientId : undefined }} />
        </div>
      )}

      {props.readOnly && <p className="text-sm text-muted">Registrado em {formatDateTime(activity.createdAt)}</p>}

      {!props.readOnly && !final && (
        <div className="flex flex-col gap-2">
          {/* No celular, grade de duas colunas: a ação principal ocupa a linha toda.
              A partir do sm, uma linha só. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {dayArrived && (
              <Button className="col-span-2 sm:col-auto" onClick={() => props.onAction('complete', activity)}>
                {directLanguage ? 'Avaliar atividade' : 'Conta como foi?'}
              </Button>
            )}
            {activity.status === 'PLANEJADA' && (
              <Button
                variant={dayArrived ? 'secondary' : 'primary'}
                className={dayArrived ? HALF_WIDTH : 'col-span-2 sm:col-auto'}
                onClick={() => props.onAction('start', activity)}
              >
                Registrar vontade
              </Button>
            )}
            {dayArrived && (
              <Button
                variant="secondary"
                className={activity.status === 'PLANEJADA' ? HALF_WIDTH : 'col-span-2 sm:col-auto'}
                onClick={() => props.onAction('notDone', activity)}
              >
                Não aconteceu
              </Button>
            )}
          </div>
          {/* Editar e excluir ficam à parte, mais discretos que as ações do dia a dia. */}
          <div className="flex gap-1">
            <Button variant="ghost" className="px-3" onClick={() => props.onAction('edit', activity)}>
              Editar
            </Button>
            <Button variant="ghost" className="px-3" onClick={() => props.onAction('delete', activity)}>
              Excluir
            </Button>
          </div>
        </div>
      )}

      {/* Destacar para a profissional (DEC-147): em qualquer estado, também na concluída. */}
      {!props.readOnly && <ActivityHighlight activity={activity} />}

      {/* Fotos (DEC-104): o paciente põe e tira conforme o estado; a profissional só vê.
          Depois dos botões, para a ação do dia ficar no alto do cartão no celular (revisor-telas). */}
      {galleryAccepted ? <RecordAttachment target="activity" id={activity.id}
        patientId={props.readOnly ? props.patientId : undefined} readOnly={props.readOnly}
        canChange={!props.readOnly && activity.photosOpen && activity.status !== 'NAO_REALIZADA'}
        canRemove={!props.readOnly && (activity.photosOpen || activity.status === 'NAO_REALIZADA')} />
      : <ActivityPhotos
        activity={activity}
        viewer={props.readOnly ? { kind: 'therapist', patientId: props.patientId } : { kind: 'patient' }}
      />}
      {galleryAccepted && !props.readOnly && !noTimePressure && activity.photosOpen && activity.photosDeadline && <p className="text-sm text-muted">
        Dá para adicionar ou remover anexos {formatAlternativeDeadline(activity.photosDeadline)}.
      </p>}
      {!galleryAccepted && ((!props.readOnly && activity.photosOpen) || activity.photos.length > 0 || (props.readOnly && props.showVideo)) && <Button variant="secondary" onClick={() => setGalleryConsentOpen(true)} className="self-start">
        Liberar opções dos anexos
      </Button>}
      {galleryConsentOpen && <Dialog title="Imagens e GIFs da atividade" onClose={() => setGalleryConsentOpen(false)}>
        <PrivacyConsentGate area="activityAttachmentMetadata" audience={props.readOnly ? 'therapist' : 'patient'} onCancel={() => setGalleryConsentOpen(false)} onAccepted={() => setGalleryConsentOpen(false)} />
      </Dialog>}
      {ACTIVITY_VIDEOS_ENABLED && (!props.readOnly || props.showVideo) && (
        <ActionVideo actionId={activity.id} activity videoOnly={galleryAccepted} patientId={props.readOnly ? props.patientId : undefined}
          canChange={!props.readOnly && activity.photosOpen && activity.status !== 'NAO_REALIZADA'}
          canRemove={!props.readOnly && (activity.photosOpen || activity.status === 'NAO_REALIZADA')} />
      )}
      {!props.readOnly && <SessionPriorityToggle type="ACTIVITY" id={activity.id} />}
      {(!props.readOnly || props.patientId) && <RecordLinksPanel type="ACTIVITY" id={activity.id} date={activity.activityDate} readOnly={props.readOnly} patientId={props.readOnly ? props.patientId : undefined} />}
      {props.readOnly && highlightedForMe && (
        <ReadControl
          patientId={props.patientId}
          type="ACTIVITY"
          record={{ id: activity.id, readStatus: activity.readStatus!, readAt: activity.readAt ?? null }}
          label={activity.name}
          updatedLabel={highlightedAgain ? 'Destacada de novo depois que você leu' : undefined}
        />
      )}
    </article>
  );
}
