import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { useInfiniteQuery, useMutation, useQueries, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { ListLoading } from '../../components/ui/list-loading';
import { LongText } from '../../components/ui/long-text';
import { PasswordField } from '../../components/ui/text-field';
import { addDays, formatDayMonth, todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { useReportUnsaved } from '../unsaved-changes/unsaved-changes-context';
import { practiceKey } from './practice-api';
import { fetchPracticeFinance } from './practice-finance-api';
import { notesTextKey } from './notes-locking';
import {
  NoteConfirmationDialog, NoteEditorDialog, NoteVersionsDialog, type NoteConfirmation, type NoteTarget,
} from './practice-note-dialogs';
import { NoteTag, NoteTextMissing } from './practice-note-ui';
import {
  correctPracticeNote, createPracticeNote, deletePracticeNoteDraft, fetchPracticeNotes, noteKindLabel, noteTitle,
  savePracticeNoteDraft, toNoteInput, voidPracticeNote, type NoteValues, type PracticeNote, type PracticeNoteConsultation,
} from './practice-notes-api';
import { NOTES_HASH } from './practice-notes-link';
import { LOCK_BUTTON, useNotesAccess, useUnlockNotes } from './use-notes-access';

// `saved` é o que a API já tem, para saber se algo mudou. Fica null depois de trancar, quando esse texto sai da
// memória e sobra só o que ela ainda não salvou.
type Editor = { target: NoteTarget; saved: NoteValues | null; values: NoteValues; consultation: PracticeNoteConsultation | null };

const newEditor = (consultation: PracticeNoteConsultation | null): Editor => {
  const values: NoteValues = { kind: 'EVOLUCAO', consultationId: consultation?.id ?? '', occurredOn: todayInAppZone(), text: '' };
  return { target: { mode: 'new' }, values, saved: values, consultation };
};
const sameValues = (a: NoteValues, b: NoteValues) => JSON.stringify(toNoteInput(a)) === JSON.stringify(toNoteInput(b));

// As consultas que já começaram e não foram desmarcadas vêm do Financeiro, a rota que filtra por ficha.
function useRecentConsultations(userId: string, patientId: string) {
  const month = todayInAppZone().slice(0, 7);
  const months = [month, addDays(`${month}-01`, -1).slice(0, 7)];
  return useQueries({
    queries: months.map((value) => ({
      queryKey: [...practiceKey(userId), 'finance', value, patientId],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchPracticeFinance(value, patientId, signal),
      retry: false,
      gcTime: 0,
    })),
    combine: (results) => ({
      isPending: results.some((result) => result.isPending),
      items: results.flatMap((result) => result.data?.entries ?? [])
        .map(({ consultationId, startsAt }) => ({ id: consultationId, startsAt }))
        .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt)),
    }),
  });
}

function UnsavedNotice() {
  return <Alert>O que você estava escrevendo ainda não foi salvo. Continua nesta tela e volta quando você abrir os registros.</Alert>;
}

function UnlockForm({ userId, unconfirmed }: { userId: string; unconfirmed: boolean }) {
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<{ field: boolean; message: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const unlock = useUnlockNotes(userId);
  const focusField = () => form.current?.querySelector('input')?.focus();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unlock.isPending) return;
    setProblem(password ? null : { field: true, message: 'Digite a sua senha.' });
    if (!password) return focusField();
    unlock.mutate(password, {
      // A senha que não abriu sai do campo e da memória: ela pode se afastar do aparelho antes de tentar de novo.
      onError: (error) => {
        const { code, message } = getApiError(error);
        setProblem({ field: code === 'INVALID_PASSWORD', message });
        setPassword('');
        unlock.reset();
        focusField();
      },
    });
  }

  return (
    <form ref={form} noValidate onSubmit={submit} className="flex max-w-md flex-col gap-4">
      {unconfirmed && (
        <Alert tone="attention">
          Os registros estão fechados nesta tela, mas ainda não deu para confirmar com o Faísca. Deixe o app aberto:
          vamos tentar de novo sozinhos. Até lá, se alguém recarregar a página, eles podem abrir sem a senha por até
          30 minutos.
        </Alert>
      )}
      {problem && !problem.field && <Alert tone="attention">{problem.message}</Alert>}
      <div className="flex flex-col gap-1">
        <h4 className="text-lg font-semibold">Confirme que é você</h4>
        <p className="text-muted">
          Digite a senha da sua conta para abrir os registros neste aparelho. Fecham sozinhos depois de 30 minutos sem uso.
        </p>
      </div>
      <PasswordField label="Sua senha" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)}
        hint="Se outras pessoas usam este aparelho, tire a senha do Faísca das senhas salvas do navegador."
        error={problem?.field ? problem.message : undefined} />
      <Button type="submit" className="self-start" disabled={unlock.isPending}>{unlock.isPending ? 'Abrindo…' : 'Abrir registros'}</Button>
    </form>
  );
}

function CardAction({ onClick, describedBy, children }: { onClick: () => void; describedBy: string; children: string }) {
  return (
    <button type="button" onClick={onClick} aria-describedby={describedBy}
      className="inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-primary-text underline underline-offset-4">
      {children}
    </button>
  );
}

function NoteCard({ note, onEdit, onVersions, onConfirm }: {
  note: PracticeNote;
  onEdit: () => void;
  onVersions: () => void;
  onConfirm: (kind: NoteConfirmation['kind']) => void;
}) {
  const day = (value: string) => formatDayMonth(todayInAppZone(new Date(value)));
  const readable = note.text !== null;
  const titleId = useId();
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-bg p-3.5">
      <h4 id={titleId} tabIndex={-1} className="font-semibold">{noteTitle(note)}</h4>
      <div className="flex flex-wrap gap-2">
        <NoteTag tone="kind">{noteKindLabel[note.kind]}</NoteTag>
        {note.status === 'DRAFT' && <NoteTag>Rascunho</NoteTag>}
        {note.version > 1 && note.finalizedAt && <NoteTag>Corrigido em {day(note.finalizedAt)}</NoteTag>}
        {note.voidedAt && <NoteTag>Anulado em {day(note.voidedAt)}</NoteTag>}
      </div>
      {note.text === null ? <NoteTextMissing /> : <LongText text={note.text} />}
      {(note.kind === 'RESERVADO' || note.status === 'VOID') && <p className="text-sm text-muted">Fica fora da cópia para o paciente.</p>}
      <div className="flex flex-wrap gap-x-5">
        {readable && note.status === 'DRAFT' && (
          <>
            <CardAction describedBy={titleId} onClick={onEdit}>Continuar escrevendo</CardAction>
            <CardAction describedBy={titleId} onClick={() => onConfirm('delete')}>Apagar rascunho</CardAction>
          </>
        )}
        {readable && note.status === 'FINAL' && <CardAction describedBy={titleId} onClick={onEdit}>Corrigir</CardAction>}
        {note.version > 1 && <CardAction describedBy={titleId} onClick={onVersions}>Ver versões anteriores</CardAction>}
        {readable && note.status === 'FINAL' && <CardAction describedBy={titleId} onClick={() => onConfirm('void')}>Anular</CardAction>}
      </div>
    </li>
  );
}

// O que só existe com os registros abertos. Ao fechar, sai da tela inteiro, e o texto sai da memória junto.
function OpenNotes({ patientId, patientName, userId, heading, unsaved, editor, onEditor, fromAgenda, onArrived, save, refresh, onFeedback, onLock, guarded }: {
  patientId: string;
  patientName: string;
  userId: string;
  heading: RefObject<HTMLHeadingElement | null>;
  unsaved: boolean;
  editor: Editor | null;
  onEditor: (editor: Editor | null) => void;
  fromAgenda: PracticeNoteConsultation | null;
  onArrived: (editor: Editor | null) => void;
  save: UseMutationResult<void, Error, boolean>;
  refresh: () => Promise<void>;
  onFeedback: (text: string) => void;
  onLock: () => void;
  guarded: <T>(request: Promise<T>) => Promise<T>;
}) {
  const [confirming, setConfirming] = useState<NoteConfirmation | null>(null);
  const [versionsOf, setVersionsOf] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  // Para onde o foco vai quando a janela fechar: o botão que a abriu ou, depois de salvar, o título do cartão.
  const opener = useRef<HTMLElement | null>(null);
  const afterClose = useRef<'opener' | 'card' | 'section'>('opener');
  const firstNew = useRef<number | null>(null);

  const notes = useInfiniteQuery({
    queryKey: [...notesTextKey(userId), 'list', patientId],
    queryFn: ({ pageParam, signal }) => guarded(fetchPracticeNotes(patientId, pageParam, signal)),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next ?? undefined,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const items = notes.data?.pages.flatMap((page) => page.notes) ?? [];
  const consultations = useRecentConsultations(userId, patientId);
  const withNote = new Set(items.flatMap(({ status, consultation }) => (status !== 'VOID' && consultation ? [consultation.id] : [])));
  const ready = !!notes.data && !consultations.isPending;

  const confirm = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: ({ kind, id, revision, version }: NoteConfirmation) =>
      guarded(kind === 'delete' ? deletePracticeNoteDraft(id, revision) : voidPracticeNote(id, version)),
    onSuccess: (_, { kind }) => {
      onFeedback(kind === 'delete' ? 'Rascunho apagado.' : 'Registro anulado.');
      afterClose.current = kind === 'delete' ? 'section' : 'card';
      setConfirming(null);
    },
    onSettled: refresh,
  });

  // Antes de abrir uma janela.
  function opening() {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    afterClose.current = 'opener';
    onFeedback('');
  }

  function openEditor(next: Editor) {
    opening();
    save.reset();
    onEditor(next);
  }

  function edit({ id, status, revision, version, kind, occurredOn, consultation, text }: PracticeNote) {
    const values: NoteValues = { kind, consultationId: consultation?.id ?? '', occurredOn, text: text ?? '' };
    openEditor({
      target: status === 'DRAFT' ? { mode: 'draft', id, revision } : { mode: 'correction', id, version },
      values, saved: values, consultation,
    });
  }

  const alreadyWritten = !!fromAgenda && withNote.has(fromAgenda.id);
  useEffect(() => {
    if (ready && fromAgenda) onArrived(alreadyWritten ? null : newEditor(fromAgenda));
  }, [ready, fromAgenda, alreadyWritten, onArrived]);

  const dialogOpen = !!(editor || confirming || versionsOf);
  const hadDialog = useRef(dialogOpen);
  useEffect(() => {
    const closed = hadDialog.current && !dialogOpen;
    hadDialog.current = dialogOpen;
    if (!closed) return;
    const button = opener.current?.isConnected ? opener.current : null;
    const card = button?.closest('li')?.querySelector('h4');
    const target = { opener: button, card: card ?? button, section: null }[afterClose.current];
    (target ?? heading.current)?.focus({ preventScroll: true });
  }, [dialogOpen, heading]);

  useEffect(() => {
    if (firstNew.current === null || items.length <= firstNew.current) return;
    list.current?.children[firstNew.current]?.querySelector('h4')?.focus();
    firstNew.current = null;
  }, [items.length]);

  const options = [...consultations.items];
  if (editor?.consultation && !options.some(({ id }) => id === editor.consultation!.id)) options.push(editor.consultation);

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" {...LOCK_BUTTON} onClick={onLock}>Trancar</Button>
        <Button disabled={!ready} onClick={() => openEditor(newEditor(consultations.items.find(({ id }) => !withNote.has(id)) ?? null))}>Novo registro</Button>
      </div>
      {notes.isPending && <ListLoading />}
      {notes.isError && !notes.isFetchNextPageError && (
        <div className="flex flex-col items-start gap-3">
          <Alert tone="attention">{getApiError(notes.error).message}</Alert>
          <Button variant="secondary" onClick={() => { void refresh(); }}>Tentar de novo</Button>
        </div>
      )}
      {notes.data && items.length === 0 && <p className="text-muted">Nenhum registro nesta ficha.</p>}
      {items.length > 0 && (
        <ul ref={list} className="flex min-w-0 flex-col gap-3">
          {items.map((note) => (
            <NoteCard key={note.id} note={note} onEdit={() => edit(note)}
              onVersions={() => { opening(); setVersionsOf(note.id); }}
              onConfirm={(kind) => {
                opening();
                confirm.reset();
                setConfirming({ kind, id: note.id, revision: note.revision, version: note.version, label: noteTitle(note) });
              }} />
          ))}
        </ul>
      )}
      {notes.isFetchNextPageError && <Alert tone="attention">{getApiError(notes.error).message}</Alert>}
      {notes.hasNextPage && (
        // Sem `disabled`: o botão perderia o foco enquanto carrega.
        <Button variant="secondary" className="self-start" aria-disabled={notes.isFetchingNextPage} onClick={() => {
          if (notes.isFetchingNextPage) return;
          firstNew.current = items.length;
          void notes.fetchNextPage();
        }}>
          {notes.isFetchingNextPage ? 'Carregando…' : 'Ver registros anteriores'}
        </Button>
      )}
      {editor && (
        <NoteEditorDialog target={editor.target} values={editor.values} patientName={patientName} unsaved={unsaved}
          consultations={options.map((item) => ({ ...item, hasNote: withNote.has(item.id) && item.id !== editor.consultation?.id }))}
          pending={save.isPending} error={save.error}
          onChange={(values) => onEditor({ ...editor, values })}
          onSave={(finalize) => { afterClose.current = 'card'; save.mutate(finalize); }}
          // O erro de um salvamento guarda o texto enviado: sai da memória junto com a janela.
          onClose={() => { afterClose.current = 'opener'; save.reset(); onEditor(null); }} onLock={onLock} />
      )}
      {confirming && (
        <NoteConfirmationDialog request={confirming} pending={confirm.isPending} error={confirm.error}
          onConfirm={() => confirm.mutate(confirming)} onClose={() => setConfirming(null)} />
      )}
      {versionsOf && <NoteVersionsDialog noteId={versionsOf} userId={userId} guarded={guarded} onClose={() => setVersionsOf(null)} />}
    </>
  );
}

// Registros de sessão na ficha (DEC-193, DEC-196, DEC-200). Aqui fica só o que atravessa a tranca: o que ela
// ainda não salvou e o salvamento em andamento.
export function PracticeNotes({ patientId, patientName, userId, onWrite }: {
  patientId: string;
  patientName: string;
  userId: string;
  // Antes de abrir a janela de escrever, para a ficha não trocar enquanto há texto por salvar.
  onWrite: () => void;
}) {
  const client = useQueryClient();
  const access = useNotesAccess(userId);
  const { open, guarded } = access;
  const { hash, state } = useLocation();
  // Veio da Agenda, em "Escrever registro": abre a janela já com a consulta, assim que a lista carregar.
  const [fromAgenda, setFromAgenda] = useState(() => (state as { noteFor?: PracticeNoteConsultation } | null)?.noteFor ?? null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [feedback, setFeedback] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  const unsaved = !!editor && !(editor.saved && sameValues(editor.values, editor.saved));
  useReportUnsaved(unsaved);

  const refresh = () => client.invalidateQueries({ queryKey: notesTextKey(userId) });
  // Fora do OpenNotes: se os registros fecharem no meio, a janela volta ainda salvando, sem criar outro rascunho.
  const save = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: async (finalize: boolean) => {
      if (!editor) return;
      const input = toNoteInput(editor.values);
      let { target } = editor;
      if (target.mode === 'correction') return guarded(correctPracticeNote(target.id, { ...input, version: target.version }));
      if (target.mode === 'new') {
        const { id, revision } = await guarded(createPracticeNote(patientId, input));
        const created: NoteTarget = { mode: 'draft', id, revision };
        target = created;
        // Se finalizar falhar, a próxima tentativa continua neste rascunho em vez de criar outro.
        setEditor((current) => current && { ...current, target: created, saved: editor.values });
        if (!finalize) return;
      }
      await guarded(savePracticeNoteDraft(target.id, { ...input, revision: target.revision, finalize }));
    },
    onSuccess: (_, finalize) => {
      setFeedback(editor?.target.mode === 'correction' ? 'Correção salva.' : finalize ? 'Registro finalizado.' : 'Rascunho salvo.');
      setEditor(null);
    },
    onSettled: refresh,
  });
  // O erro de um salvamento guarda o texto enviado: com os registros fechados, sai da memória.
  const { isError: saveFailed, reset: resetSave } = save;
  useEffect(() => { if (!open && saveFailed) resetSave(); }, [open, saveFailed, resetSave]);

  // Ao fechar, só o que ainda não foi salvo continua na memória.
  if (!open && editor?.saved) setEditor(unsaved ? { ...editor, saved: null } : null);

  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setFeedback(open ? '' : access.locking ? 'Registros trancados.' : 'Os registros fecharam. Digite a senha para abrir de novo.');
  }

  function changeEditor(next: Editor | null) {
    if (next && !editor) onWrite();
    setEditor(next);
  }
  const arrived = useCallback((next: Editor | null) => {
    setFromAgenda(null);
    if (next) onWrite();
    setEditor((current) => current ?? next);
  }, [onWrite]);

  // O que tinha o foco sumiu ao abrir ou fechar: ele vai para o título, e não para o começo da página.
  const focusedFor = useRef(open);
  useEffect(() => {
    if (focusedFor.current === open) return;
    focusedFor.current = open;
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (hash === NOTES_HASH) heading.current?.focus();
  }, [hash]);

  let content: ReactNode;
  if (access.checking) content = <ListLoading />;
  else if (open) {
    content = (
      <OpenNotes patientId={patientId} patientName={patientName} userId={userId} heading={heading} unsaved={unsaved}
        editor={editor} onEditor={changeEditor} fromAgenda={fromAgenda} onArrived={arrived}
        save={save} refresh={refresh} onFeedback={setFeedback} onLock={access.lock} guarded={guarded} />
    );
  } else {
    content = (
      <>
        {unsaved && <UnsavedNotice />}
        {access.error ? (
          <div className="flex flex-col items-start gap-3">
            <Alert tone="attention">{getApiError(access.error).message}</Alert>
            <Button variant="secondary" onClick={access.retry}>Tentar de novo</Button>
          </div>
        ) : <UnlockForm userId={userId} unconfirmed={access.lockFailed} />}
      </>
    );
  }
  // "Registros trancados." só depois de a API confirmar.
  const status = access.locking ? (access.lockFailed ? '' : 'Trancando…') : access.error ? '' : feedback;

  return (
    <section id={NOTES_HASH.slice(1)} aria-labelledby="practice-notes-title"
      className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-5">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 ref={heading} id="practice-notes-title" tabIndex={-1} className="text-sm font-semibold uppercase tracking-wide text-muted">
          Registros da sessão
        </h3>
        <p className="text-sm text-muted">Só você lê no Faísca. O texto fica criptografado no banco.</p>
      </div>
      {content}
      <p role="status" className="text-sm text-primary-text empty:sr-only">{status}</p>
    </section>
  );
}
