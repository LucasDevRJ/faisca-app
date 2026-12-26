import { useState, type FormEvent } from 'react';
import { Dialog, DialogActions, DialogForm } from '../../components/ui/dialog';
import { ScoreField } from '../../components/ui/score-field';
import { TextAreaField } from '../../components/ui/text-field';
import { getApiError } from '../auth/auth-api';
import { useAccessibility } from '../profile/use-profile';
import { RecordLinksField } from '../record-links/record-links-field';
import { PARTIAL_RECORD_LINKS_WARNING, useRecordLinkDraft } from '../record-links/use-record-link-draft';
import { useUnsavedDialog } from '../unsaved-changes/unsaved-changes-context';
import { SCORE_TEXT } from './action-labels';
import { OBSERVATION_MAX, type Action } from './actions-api';
import { useDeleteAction, useEvaluateAction, useMarkActionNotDone } from './use-actions';

// Diálogos da Ação (DEC-052): contar como foi, "não deu desta vez" e excluir a planejada.

function observationError(value: string) {
  return value.trim().length > OBSERVATION_MAX ? `A observação pode ter até ${OBSERVATION_MAX} caracteres.` : undefined;
}

function optional(value: string) {
  return value.trim() || undefined;
}

type Done = (message?: string) => void;

export function EvaluateActionDialog({ action, onClose, onDone }: { action: Action; onClose: () => void; onDone: Done }) {
  const { directLanguage } = useAccessibility();
  const [pleasure, setPleasure] = useState<number | null>(null);
  const [achievement, setAchievement] = useState<number | null>(null);
  const [observation, setObservation] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const evaluate = useEvaluateAction();
  const relatedLinks = useRecordLinkDraft({ type: 'ACTION', id: action.id, date: action.actionDate });
  const dialog = useUnsavedDialog([pleasure, achievement, observation, relatedLinks.changed], onClose);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = {
      pleasure: pleasure === null ? 'Escolha uma nota.' : undefined,
      achievement: achievement === null ? 'Escolha uma nota.' : undefined,
      observation: observationError(observation),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    evaluate.mutate(
      { id: action.id, input: { pleasure: pleasure!, achievement: achievement!, observation: optional(observation) } },
      {
        onSuccess: async () => {
          const { failed } = await relatedLinks.sync(action.id);
          onDone(failed > 0 ? PARTIAL_RECORD_LINKS_WARNING : undefined);
        },
      },
    );
  }

  return (
    <Dialog
      title={directLanguage ? 'Avaliar ação' : 'Conta como foi?'}
      description={`${action.name} · você esperava ${action.expectation} de 10`}
      {...dialog}
    >
      <DialogForm onSubmit={handleSubmit} error={evaluate.error ? getApiError(evaluate.error).message : null}>
        <ScoreField
          label={SCORE_TEXT.pleasure.label}
          minLabel={SCORE_TEXT.pleasure.min}
          maxLabel={SCORE_TEXT.pleasure.max}
          value={pleasure}
          onChange={setPleasure}
          error={errors.pleasure}
        />
        <ScoreField
          label={SCORE_TEXT.achievement.label}
          minLabel={SCORE_TEXT.achievement.min}
          maxLabel={SCORE_TEXT.achievement.max}
          value={achievement}
          onChange={setAchievement}
          error={errors.achievement}
        />
        <TextAreaField
          label="Observação (opcional)"
          rows={3}
          value={observation}
          onChange={(e) => setObservation(e.target.value)}
          error={errors.observation}
          limit={OBSERVATION_MAX}
          lightReview={{ field: 'ACTION_OBSERVATION', onApply: setObservation }}
        />
        <RecordLinksField draft={relatedLinks} disabled={evaluate.isPending} />
        <DialogActions submitLabel="Salvar" pending={evaluate.isPending} onCancel={dialog.onClose} />
      </DialogForm>
    </Dialog>
  );
}

export function NotDoneActionDialog({ action, onClose, onDone }: { action: Action; onClose: () => void; onDone: Done }) {
  const { directLanguage } = useAccessibility();
  const [observation, setObservation] = useState('');
  const [error, setError] = useState<string>();
  const notDone = useMarkActionNotDone();
  const relatedLinks = useRecordLinkDraft({ type: 'ACTION', id: action.id, date: action.actionDate });
  const dialog = useUnsavedDialog([observation, relatedLinks.changed], onClose);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = observationError(observation);
    setError(invalid);
    if (invalid) return;
    notDone.mutate(
      { id: action.id, observation: optional(observation) },
      {
        onSuccess: async () => {
          const { failed } = await relatedLinks.sync(action.id);
          onDone(failed > 0 ? PARTIAL_RECORD_LINKS_WARNING : undefined);
        },
      },
    );
  }

  return (
    <Dialog
      title={directLanguage ? 'Registrar que não realizou' : 'Tudo bem, não deu desta vez'}
      description="A ação continua registrada. Quer contar o que aconteceu?"
      {...dialog}
    >
      <DialogForm onSubmit={handleSubmit} error={notDone.error ? getApiError(notDone.error).message : null}>
        <TextAreaField
          label="Observação (opcional)"
          rows={3}
          value={observation}
          onChange={(e) => setObservation(e.target.value)}
          error={error}
          limit={OBSERVATION_MAX}
          lightReview={{ field: 'ACTION_OBSERVATION', onApply: setObservation }}
        />
        <RecordLinksField draft={relatedLinks} disabled={notDone.isPending} />
        <DialogActions submitLabel="Salvar" pending={notDone.isPending} onCancel={dialog.onClose} />
      </DialogForm>
    </Dialog>
  );
}

export function DeleteActionDialog({ action, onClose, onDone }: { action: Action; onClose: () => void; onDone: Done }) {
  const remove = useDeleteAction();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    remove.mutate(action.id, { onSuccess: () => onDone('Ação excluída.') });
  }

  return (
    <Dialog title="Excluir esta ação?" description={action.name} onClose={onClose}>
      <DialogForm onSubmit={handleSubmit} error={remove.error ? getApiError(remove.error).message : null}>
        <DialogActions submitLabel="Excluir" pending={remove.isPending} onCancel={onClose} />
      </DialogForm>
    </Dialog>
  );
}
