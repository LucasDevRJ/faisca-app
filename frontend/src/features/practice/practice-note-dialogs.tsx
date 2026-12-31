import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { FieldError } from '../../components/ui/field-error';
import { choiceCardClasses, fieldClasses } from '../../components/ui/field-styles';
import { ListLoading } from '../../components/ui/list-loading';
import { LongText } from '../../components/ui/long-text';
import { TextAreaField } from '../../components/ui/text-field';
import { formatFullDate, todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { useGuardedDialog } from '../unsaved-changes/unsaved-changes-context';
import {
  consultationLabel, fetchPracticeNote, FIRST_NOTE_DATE, noteKindLabel, noteTitle, PRACTICE_NOTE_MAX_LENGTH,
  type NoteValues, type PracticeNoteConsultation, type PracticeNoteKind,
} from './practice-notes-api';
import { NoteTag, NoteTextMissing } from './practice-note-ui';
import { notesTextKey } from './notes-locking';
import { LOCK_BUTTON } from './use-notes-access';

export type NoteTarget =
  | { mode: 'new' }
  | { mode: 'draft'; id: string; revision: number }
  | { mode: 'correction'; id: string; version: number };

const kinds = Object.keys(noteKindLabel) as PracticeNoteKind[];
const editorTitle = { new: 'Novo registro', draft: 'Continuar registro', correction: 'Corrigir registro' };
// O registro mudou por fora: salvar de novo não resolve, e o texto digitado não pode se perder.
const STALE_CODES = [
  'PRACTICE_NOTE_CHANGED', 'PRACTICE_NOTE_FINALIZED', 'PRACTICE_NOTE_VOIDED', 'PRACTICE_NOTE_NOT_FINAL',
  'PRACTICE_NOTE_UNREADABLE', 'PRACTICE_NOTE_TOO_MANY_VERSIONS', 'PRACTICE_PATIENT_ARCHIVED',
];

function valuesErrors({ consultationId, occurredOn, text }: NoteValues) {
  const length = text.trim().length;
  return {
    text: length === 0 ? 'Escreva o registro.' : length > PRACTICE_NOTE_MAX_LENGTH ? 'Use até 20.000 caracteres.' : undefined,
    occurredOn: !consultationId && (!occurredOn || occurredOn < FIRST_NOTE_DATE || occurredOn > todayInAppZone())
      ? 'Escolha uma data até hoje.' : undefined,
  };
}

// Os valores ficam em quem abre esta janela: se os registros trancarem no meio, ela sai da tela e o que
// ainda não foi salvo volta quando abrirem de novo (DEC-196).
export function NoteEditorDialog({ target, values, consultations, patientName, unsaved, pending, error, onChange, onSave, onClose, onLock }: {
  target: NoteTarget;
  values: NoteValues;
  consultations: (PracticeNoteConsultation & { hasNote: boolean })[];
  patientName: string;
  unsaved: boolean;
  pending: boolean;
  error: unknown;
  onChange: (values: NoteValues) => void;
  onSave: (finalize: boolean) => void;
  onClose: () => void;
  onLock: () => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const dialog = useGuardedDialog(unsaved, onClose);
  const dateId = useId();
  const hintId = useId();
  const confirmText = useRef<HTMLParagraphElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirming) confirmText.current?.focus();
    else if (wasConfirming.current) form.current?.querySelector('textarea')?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);
  const errors = valuesErrors(values);
  const valid = !errors.text && !errors.occurredOn;
  const apiError = error ? getApiError(error) : null;
  const dateError = (submitted ? errors.occurredOn : undefined) ?? apiError?.fields.occurredOn;
  const correction = target.mode === 'correction';

  // O campo com erro ganha o foco: o leitor de tela o lê, e no celular ele pode estar fora da vista.
  function check() {
    setSubmitted(true);
    if (!valid) requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    return valid && !pending;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!check()) return;
    if (correction) onSave(true);
    else setConfirming(true);
  }

  function saveDraft() {
    if (check()) onSave(false);
  }

  const failure = apiError && (
    <Alert tone="attention">
      {apiError.message}
      {STALE_CODES.includes(apiError.code) && ' O que você escreveu continua aqui: copie o texto antes de fechar.'}
    </Alert>
  );

  return (
    <Dialog title={confirming ? 'Finalizar registro' : editorTitle[target.mode]} {...dialog} preventClose={pending}
      description={<span className="[overflow-wrap:anywhere]">{patientName}</span>}>
      {confirming ? (
        <>
          {failure}
          <p ref={confirmText} tabIndex={-1}>
            Depois de finalizado, o registro não pode ser editado nem apagado. Para mudar algo, você faz uma
            correção, e a versão anterior continua guardada.
          </p>
          <DialogFooter>
            <Button variant="secondary" disabled={pending} onClick={() => setConfirming(false)}>Voltar ao texto</Button>
            <Button disabled={pending} onClick={() => onSave(true)}>{pending ? 'Finalizando…' : 'Finalizar'}</Button>
          </DialogFooter>
        </>
      ) : (
        <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-5">
          {failure}
          <fieldset disabled={pending} className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 font-medium">
                Consulta
                <select className={`min-h-11 ${fieldClasses}`} value={values.consultationId} aria-describedby={hintId}
                  onChange={(event) => onChange({ ...values, consultationId: event.target.value })}>
                  {consultations.map((item) => (
                    <option key={item.id} value={item.id}>{consultationLabel(item)}{item.hasNote ? ' · já tem registro' : ''}</option>
                  ))}
                  <option value="">Outro dia, sem consulta na agenda</option>
                </select>
              </label>
              <p id={hintId} className="text-sm text-muted">
                Aparecem as consultas deste mês e do mês passado. Para uma mais antiga, abra a consulta na Agenda.
              </p>
              {!values.consultationId && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={dateId} className="font-medium">Dia do atendimento</label>
                  <input id={dateId} type="date" className={`min-h-11 ${fieldClasses}`} min={FIRST_NOTE_DATE} max={todayInAppZone()}
                    value={values.occurredOn} aria-invalid={!!dateError} aria-describedby={dateError ? `${dateId}-error` : undefined}
                    onChange={(event) => onChange({ ...values, occurredOn: event.target.value })} />
                  {dateError && <FieldError id={`${dateId}-error`}>{dateError}</FieldError>}
                </div>
              )}
            </div>
            <fieldset className="flex min-w-0 flex-col">
              <legend className="mb-2 font-medium">Tipo</legend>
              <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                {kinds.map((kind) => (
                  <label key={kind} className={`flex min-h-11 min-w-0 items-center gap-2 px-2 py-3 ${choiceCardClasses}`}>
                    <input type="radio" name="kind" value={kind} checked={values.kind === kind} onChange={() => onChange({ ...values, kind })} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{noteKindLabel[kind]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <TextAreaField label="Registro" rows={8} limit={PRACTICE_NOTE_MAX_LENGTH} autoComplete="off" spellCheck={false} value={values.text}
              hint={values.kind === 'RESERVADO'
                ? 'Registro documental seu. Fica fora da cópia para o paciente.'
                : 'O paciente pode pedir uma cópia deste tipo de registro.'}
              onChange={(event) => onChange({ ...values, text: event.target.value })}
              error={(submitted ? errors.text : undefined) ?? apiError?.fields.text} />
          </fieldset>
          <Button variant="ghost" className="self-start px-2 text-sm underline underline-offset-4" disabled={pending} {...LOCK_BUTTON} onClick={onLock}>
            Trancar registros
          </Button>
          <DialogFooter>
            <Button variant="secondary" disabled={pending} onClick={dialog.onClose}>Cancelar</Button>
            {!correction && <Button variant="secondary" disabled={pending} onClick={saveDraft}>{pending ? 'Salvando…' : 'Salvar rascunho'}</Button>}
            <Button type="submit" className={correction ? '' : 'col-span-2'} disabled={pending}>
              {!correction ? 'Finalizar' : pending ? 'Salvando…' : 'Salvar correção'}
            </Button>
          </DialogFooter>
        </form>
      )}
    </Dialog>
  );
}

const confirmation = {
  delete: {
    title: 'Apagar rascunho',
    text: 'O rascunho sai do Faísca e não dá para recuperar.',
    action: 'Apagar rascunho',
  },
  void: {
    title: 'Anular registro',
    text: 'Serve para um registro escrito na ficha errada, por exemplo. Ele continua no histórico, fica fora da cópia para o paciente e não muda mais. Não dá para desfazer.',
    action: 'Anular registro',
  },
};
export type NoteConfirmation = { kind: keyof typeof confirmation; id: string; revision: number; version: number; label: string };

export function NoteConfirmationDialog({ request, pending, error, onConfirm, onClose }: {
  request: NoteConfirmation;
  pending: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { title, text, action } = confirmation[request.kind];
  return (
    <Dialog title={title} description={request.label} onClose={onClose} preventClose={pending}>
      <p>{text}</p>
      {error ? <Alert tone="attention">{getApiError(error).message}</Alert> : null}
      <DialogFooter>
        <Button variant="secondary" disabled={pending} onClick={onClose}>Voltar</Button>
        <Button disabled={pending} onClick={onConfirm}>{pending ? 'Salvando…' : action}</Button>
      </DialogFooter>
    </Dialog>
  );
}

export function NoteVersionsDialog({ noteId, userId, guarded, onClose }: {
  noteId: string;
  userId: string;
  guarded: <T>(request: Promise<T>) => Promise<T>;
  onClose: () => void;
}) {
  const note = useQuery({
    queryKey: [...notesTextKey(userId), 'note', noteId],
    queryFn: ({ signal }) => guarded(fetchPracticeNote(noteId, signal)),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return (
    <Dialog title="Versões anteriores" description="Cada correção guarda o registro como ele estava antes." onClose={onClose}>
      {note.isPending && <ListLoading />}
      {note.isError && <Alert tone="attention">{getApiError(note.error).message}</Alert>}
      {note.data && (
        <ul className="flex flex-col gap-3">
          {note.data.previousVersions.map((version) => (
            <li key={version.version} className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3">
              <h3 className="font-semibold">{noteTitle(version)}</h3>
              <div className="flex flex-wrap gap-2">
                <NoteTag tone="kind">{noteKindLabel[version.kind]}</NoteTag>
                {version.finalizedAt && <NoteTag>Versão de {formatFullDate(todayInAppZone(new Date(version.finalizedAt)))}</NoteTag>}
              </div>
              {version.text === null ? <NoteTextMissing /> : <LongText text={version.text} />}
            </li>
          ))}
        </ul>
      )}
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>Fechar</Button>
      </DialogFooter>
    </Dialog>
  );
}
