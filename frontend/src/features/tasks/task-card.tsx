import { todayInAppZone } from '../activities/week';
import type { ReactNode } from 'react';
import { ReadReceiptLine } from '../read-receipts/read-receipt-line';
import { MentionedLongText } from '../record-links/mentioned-long-text';
import { RESPONSE_LABELS } from './task-labels';
import type { Task } from './tasks-api';
import { RecordLinksPanel } from '../record-links/record-links-panel';
import { SessionPriorityToggle } from '../session-priorities/session-priorities';
import { recordAnchorId } from '../record-links/record-links-format';
export function TaskCard({ task, children, footer, patientId, readOnly = false }: { task: Task; children?: ReactNode; footer?: ReactNode; patientId?: string; readOnly?: boolean }) {
  return <article id={recordAnchorId(task.id)} tabIndex={-1} aria-labelledby={`task-${task.id}`} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft">
    <h2 id={`task-${task.id}`} className="text-lg font-semibold break-words">{task.title ?? 'Tarefa'}</h2>
    <MentionedLongText text={task.description} field="description" source={{ type: 'TASK', id: task.id, version: task.updatedAt, readOnly, patientId }} />
    {task.agreedWith && <p className="text-sm text-muted break-words">Combinada com {task.agreedWith.name}</p>}
    {task.responseStatus && <div className="flex flex-col gap-2 border-t border-border pt-3">
      <p className="font-medium">{RESPONSE_LABELS[task.responseStatus]}</p>
      {task.responseText && <MentionedLongText text={task.responseText} field="responseText" source={{ type: 'TASK', id: task.id, version: task.updatedAt, readOnly, patientId }} />}
    </div>}
    {children}
    {footer}
    {/* Só na visão do paciente, com a tarefa respondida, e se a profissional ativou (DEC-118). */}
    {!readOnly && task.respondedAt && <ReadReceiptLine type="TASK" id={task.id} />}
    {!readOnly && task.respondedAt && <SessionPriorityToggle type="TASK" id={task.id} />}
    {(!readOnly || patientId) && <RecordLinksPanel type="TASK" id={task.id} date={todayInAppZone(new Date(task.createdAt))} readOnly={readOnly} patientId={patientId} />}
  </article>;
}
