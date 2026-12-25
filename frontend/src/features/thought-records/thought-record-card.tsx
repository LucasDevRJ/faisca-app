import { useId, type ReactNode } from 'react';
import { ReadReceiptLine } from '../read-receipts/read-receipt-line';
import { Link } from 'react-router';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { MentionedLongText } from '../record-links/mentioned-long-text';
import type { MentionSource } from '../record-links/use-record-mentions';
import { formatDayMonth } from '../activities/week';
import { formatDateTime } from '../links/link-format';
import { useAccessibility } from '../profile/use-profile';
import {
  alternativeAddedLater,
  emotionName,
  FIELD_TEXT,
  formatAlternativeDeadline,
} from './thought-record-labels';
import type { EmotionEntry, ThoughtRecord } from './thought-records-api';
import { RecordLinksPanel } from '../record-links/record-links-panel';
import { SessionPriorityToggle } from '../session-priorities/session-priorities';
import { recordAnchorId } from '../record-links/record-links-format';
import { RecordAttachment } from '../record-attachments/record-attachments';
import { ExternalLinksList } from '../external-videos/external-links-list';
import { recordLinksOf } from '../external-videos/external-video';

// readOnly: visão da terapeuta. Sem botões e sempre com a hora do registro (a SPEC mostra à
// terapeuta as duas datas; a da situação vem no título do dia).
type ThoughtRecordCardProps =
  | { record: ThoughtRecord; onDelete: (record: ThoughtRecord) => void; readOnly?: false }
  | { record: ThoughtRecord; readOnly: true; footer?: ReactNode; patientId?: string };

// Editar e excluir só no dia em que foi registrado (DEC-039). Depois disso, o registro fica
// fixo e o backend responderia 409: esconder os botões é conforto, não segurança.
export function ThoughtRecordCard(props: ThoughtRecordCardProps) {
  const { record } = props;
  const { noTimePressure } = useAccessibility();
  const titleId = useId();
  const links = recordLinksOf(record);
  const canChange = !props.readOnly && record.editable;
  const linkPatientId = props.readOnly ? props.patientId : undefined;
  const source: MentionSource = { type: 'THOUGHT_RECORD', id: record.id, version: record.updatedAt, readOnly: props.readOnly, patientId: linkPatientId };
  // Depois do dia, sem alternativa: o botão de adicionar até a consulta, ou o convite para agendar.
  // Com o prazo encerrado, nada: o cartão não fala de prazo perdido (DEC-055).
  const missingAlternative = !props.readOnly && !record.editable && record.alternativeExplanation === null;
  const addedLater = alternativeAddedLater(record);

  return (
    <article
      id={recordAnchorId(record.id)}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 shadow-soft sm:p-4"
    >
      <h4 id={titleId} className="sr-only">
        Registro: {record.situation}
      </h4>
      <dl className="flex flex-col gap-3">
        <Field label={FIELD_TEXT.situation.label} text={record.situation} field="situation" source={source} />
        {links.length > 0 && (
          <div className="flex flex-col gap-0.5">
            <dt className="sr-only">{links.length === 1 ? 'Link' : 'Links'}</dt>
            <dd>
              <ExternalLinksList links={links} />
            </dd>
          </div>
        )}
        <RecordAttachment target="thought" id={record.id} patientId={linkPatientId} readOnly={props.readOnly} canChange={canChange} />
        <Field label={FIELD_TEXT.automaticThought.label} text={record.automaticThought} field="automaticThought" source={source}>
          <span className="text-sm text-muted">
            Acredito: <span className="font-semibold text-text tabular-nums">{record.beliefLevel}</span> de 10
          </span>
        </Field>
        <div className="flex flex-col gap-1.5">
          <dt className="text-sm font-medium text-muted">{FIELD_TEXT.emotions.label}</dt>
          <dd>
            <ul className="flex flex-wrap gap-2">
              {record.emotions.map((entry) => (
                <EmotionChip key={entry.emotion} entry={entry} />
              ))}
            </ul>
          </dd>
        </div>
        <Field label={FIELD_TEXT.behavior.label} text={record.behavior} field="behavior" source={source} />
        <Field label={FIELD_TEXT.consequence.label} text={record.consequence} field="consequence" source={source} />
        {/* Em destaque (pêssego), para a terapeuta achar rápido o que foi reestruturado. */}
        {record.alternativeExplanation !== null && (
          <div className="flex flex-col gap-0.5 rounded-md border-l-4 border-accent bg-accent/10 py-2 pr-3 pl-3">
            <dt className="text-sm font-medium text-accent-text">{FIELD_TEXT.alternativeExplanation.label}</dt>
            <dd className="flex flex-col gap-1">
              <MentionedLongText text={record.alternativeExplanation} field="alternativeExplanation" source={source} />
              {addedLater && <span className="text-sm text-muted">Adicionada em {formatDayMonth(addedLater)}</span>}
            </dd>
          </div>
        )}
      </dl>

      {missingAlternative && record.canAddAlternative && record.alternativeDeadline && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link to={`/pensamentos/${record.id}/alternativa`} className={buttonClasses('secondary')}>
            Adicionar explicação alternativa
          </Link>
          {!noTimePressure && (
            <span className="text-sm text-muted">{formatAlternativeDeadline(record.alternativeDeadline)}</span>
          )}
        </div>
      )}
      {missingAlternative && record.alternativeDeadline === null && (
        <p className="text-sm text-muted">
          Agende sua próxima consulta para poder adicionar a explicação alternativa.{' '}
          <Link to="/consultas" className="font-medium text-primary-text underline underline-offset-4">
            Ir para a agenda
          </Link>
        </p>
      )}

      {(props.readOnly || !record.editable) && (
        <p className="text-sm text-muted">Registrado em {formatDateTime(record.createdAt)}</p>
      )}

      {props.readOnly && props.footer}
      {/* Só na visão do paciente, e só se a profissional ativou (DEC-118). */}
      {!props.readOnly && <ReadReceiptLine type="THOUGHT_RECORD" id={record.id} />}

      {canChange && (
        <div className="flex gap-1">
          <Link to={`/pensamentos/${record.id}/editar`} className={buttonClasses('ghost', 'px-3')}>
            Editar
          </Link>
          <Button variant="ghost" className="px-3" onClick={() => props.onDelete(record)}>
            Excluir
          </Button>
        </div>
      )}
      {!props.readOnly && <Link to={`/pensamentos/novo?repetir=${record.id}`} className={buttonClasses('secondary', 'self-start')}>
        Tive esse pensamento de novo
      </Link>}
      {!props.readOnly && <SessionPriorityToggle type="THOUGHT_RECORD" id={record.id} />}
      {(!props.readOnly || linkPatientId) && <RecordLinksPanel type="THOUGHT_RECORD" id={record.id} date={record.situationDate} readOnly={props.readOnly} patientId={linkPatientId} />}
    </article>
  );
}

function Field({ label, text, field, source, children }: { label: string; text: string; field: string; source: MentionSource; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm font-medium text-muted">{label}</dt>
      <dd className="flex flex-col gap-1">
        <MentionedLongText text={text} field={field} source={source} />
        {children}
      </dd>
    </div>
  );
}

// Intensidade em uma cor só, variando o preenchimento (nunca vermelho/verde; frontend/CLAUDE.md).
// Com o "como me sinto agora", mostra antes → agora (DEC-055); a barra segue a de antes.
function EmotionChip({ entry }: { entry: EmotionEntry }) {
  const after = entry.intensityAfter;
  return (
    <li className="flex min-w-28 flex-col gap-1 rounded-md border border-border bg-bg px-3 py-1.5">
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-medium break-words">{emotionName(entry)}</span>
        {/* aria-label em <span> sem papel é ignorado por leitores de tela (VoiceOver): o número
            visual fica escondido e o texto completo vai num sr-only. */}
        <span className="font-semibold tabular-nums">
          <span aria-hidden="true">{after === null ? entry.intensity : `${entry.intensity} → ${after}`}</span>
          <span className="sr-only">
            {after === null
              ? `intensidade ${entry.intensity} de 10`
              : `intensidade ${entry.intensity} de 10; agora, ${after} de 10`}
          </span>
        </span>
      </span>
      <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-border">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${entry.intensity * 10}%` }} />
      </span>
    </li>
  );
}
