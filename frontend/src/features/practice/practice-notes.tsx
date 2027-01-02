import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useInfiniteQuery, useMutation, useQueries, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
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
import { NotesPdfDialog } from './practice-notes-pdf-dialog';
import {
  correctPracticeNote, createPracticeNote, deletePracticeNoteDraft, fetchPracticeNotes, noteKindLabel, notesPdfTitle, noteTitle,
  savePracticeNoteDraft, toNoteInput, voidPracticeNote, type NotesPdfType, type NoteValues, type PracticeNote,
  type PracticeNoteConsultation,
} from './practice-notes-api';
import { NOTES_HASH } from './practice-notes-link';
import { LOCK_BUTTON, useNotesAccess, useNotesArea, useUnlockNotes, type NotesAccess, type PasswordProblem } from './use-notes-access';
import { needsPracticeTwoFactor } from './use-practice';

// `saved` é o que a API já tem, para saber se algo mudou. Fica null depois de trancar, quando esse texto sai da
// memória e sobra só o que ela ainda não salvou.
type Editor = { target: NoteTarget; saved: NoteValues | null; values: NoteValues; consultation: PracticeNoteConsultation | null };

const newEditor = (consultation: PracticeNoteConsultation | null): Editor => {
  const values: NoteValues = { kind: 'EVOLUCAO', consultationId: consultation?.id ?? '', occurredOn: todayInAppZone(), text: '' };
  return { target: { mode: 'new' }, values, saved: values, consultation };
};
const sameValues = (a: NoteValues, b: NoteValues) => JSON.stringify(toNoteInput(a)) === JSON.stringify(toNoteInput(b));

// As consultas que já começaram e não foram desmarcadas vêm do Financeiro, a rota que filtra por ficha.
// Só para escrever: quem só lê pode não ter mais essa rota (DEC-201).
function useRecentConsultations(userId: string, patientId: string, enabled: boolean) {
  const month = todayInAppZone().slice(0, 7);
  const months = [month, addDays(`${month}-01`, -1).slice(0, 7)];
  return useQueries({
    // Nenhuma busca, em vez de uma desligada: a chave é a mesma de Pagamentos, que ficaria sem saber como buscar.
    queries: (enabled ? months : []).map((value) => ({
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

// Diz os dois destinos do texto porque, com o aparelho barrado (DEC-209), só dá para abrir de novo saindo da conta.
function UnsavedNotice() {
  return (
    <Alert>
      O que você estava escrevendo ainda não foi salvo. Fica só nesta tela: volta quando você abrir os registros e se
      perde se você sair da conta.
    </Alert>
  );
}

function UnlockForm({ userId, unconfirmed, refusal }: { userId: string; unconfirmed: boolean; refusal: PasswordProblem | null }) {
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState(refusal);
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
        const { code, status, message } = getApiError(error);
        setProblem({ field: code === 'INVALID_PASSWORD', message });
        setPassword('');
        unlock.reset();
        // Com o aparelho barrado (DEC-209), digitar de novo não adianta: o foco fica onde estava, sem abrir o teclado.
        if (status !== 429) focusField();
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
      {/* Sem `disabled`: o botão perderia o foco enquanto a senha é conferida. */}
      <Button type="submit" className="self-start aria-disabled:cursor-not-allowed aria-disabled:opacity-50" aria-disabled={unlock.isPending}>
        {unlock.isPending ? 'Abrindo…' : 'Abrir registros'}
      </Button>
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

function NoteCard({ note, readOnly, onEdit, onVersions, onConfirm }: {
  note: PracticeNote;
  readOnly: boolean;
  onEdit: () => void;
  onVersions: () => void;
  onConfirm: (kind: NoteConfirmation['kind']) => void;
}) {
  const day = (value: string) => formatDayMonth(todayInAppZone(new Date(value)));
  const editable = !readOnly && note.text !== null;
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
        {editable && note.status === 'DRAFT' && (
          <>
            <CardAction describedBy={titleId} onClick={onEdit}>Continuar escrevendo</CardAction>
            <CardAction describedBy={titleId} onClick={() => onConfirm('delete')}>Apagar rascunho</CardAction>
          </>
        )}
        {editable && note.status === 'FINAL' && <CardAction describedBy={titleId} onClick={onEdit}>Corrigir</CardAction>}
        {note.version > 1 && <CardAction describedBy={titleId} onClick={onVersions}>Ver versões anteriores</CardAction>}
        {editable && note.status === 'FINAL' && <CardAction describedBy={titleId} onClick={() => onConfirm('void')}>Anular</CardAction>}
      </div>
    </li>
  );
}

// O que a ficha guarda enquanto ela escreve. Quem só lê os registros não tem nada disso.
type Writing = {
  unsaved: boolean;
  editor: Editor | null;
  onEditor: (editor: Editor | null) => void;
  fromAgenda: PracticeNoteConsultation | null;
  onArrived: (editor: Editor | null) => void;
  save: UseMutationResult<void, Error, boolean>;
};

// O que só existe com os registros abertos. Ao fechar, sai da tela inteiro, e o texto sai da memória junto.
// Só para ler, na ficha arquivada ou com a área fechada (DEC-201), sobram as versões anteriores e os PDFs.
export function OpenNotes({ patientId, patientName, userId, heading, readOnly = false, writing, onFeedback, onLock, guarded }: {
  patientId: string;
  patientName: string;
  userId: string;
  heading: RefObject<HTMLHeadingElement | null>;
  readOnly?: boolean;
  writing?: Writing;
  onFeedback: (text: string) => void;
  onLock: () => void;
  guarded: <T>(request: Promise<T>) => Promise<T>;
}) {
  const [confirming, setConfirming] = useState<NoteConfirmation | null>(null);
  const [versionsOf, setVersionsOf] = useState<string | null>(null);
  const [pdf, setPdf] = useState<NotesPdfType | null>(null);
  const { editor = null, fromAgenda = null, onArrived } = writing ?? {};
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: notesTextKey(userId) });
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
  const consultations = useRecentConsultations(userId, patientId, !readOnly);
  const withNote = new Set(items.flatMap(({ status, consultation }) => (status !== 'VOID' && consultation ? [consultation.id] : [])));
  const ready = !readOnly && !!notes.data && !consultations.isPending;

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
    writing?.save.reset();
    writing?.onEditor(next);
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
    if (ready && fromAgenda) onArrived?.(alreadyWritten ? null : newEditor(fromAgenda));
  }, [ready, fromAgenda, alreadyWritten, onArrived]);

  const dialogOpen = !!(editor || confirming || versionsOf || pdf);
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
        {!readOnly && (
          <Button disabled={!ready} onClick={() => openEditor(newEditor(consultations.items.find(({ id }) => !withNote.has(id)) ?? null))}>Novo registro</Button>
        )}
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
            <NoteCard key={note.id} note={note} readOnly={readOnly} onEdit={() => edit(note)}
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
      {items.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            {(['COMPLETE', 'PATIENT_COPY'] as const).map((type) => (
              <Button key={type} variant="secondary" onClick={() => { opening(); setPdf(type); }}>{notesPdfTitle[type]}</Button>
            ))}
          </div>
          <p className="text-sm text-muted">A cópia para o paciente não leva reservados, rascunhos nem anulados.</p>
        </div>
      )}
      {writing && editor && (
        <NoteEditorDialog target={editor.target} values={editor.values} patientName={patientName} unsaved={writing.unsaved}
          consultations={options.map((item) => ({ ...item, hasNote: withNote.has(item.id) && item.id !== editor.consultation?.id }))}
          pending={writing.save.isPending} error={writing.save.error}
          onChange={(values) => writing.onEditor({ ...editor, values })}
          onSave={(finalize) => { afterClose.current = 'card'; writing.save.mutate(finalize); }}
          // O erro de um salvamento guarda o texto enviado: sai da memória junto com a janela.
          onClose={() => { afterClose.current = 'opener'; writing.save.reset(); writing.onEditor(null); }} onLock={onLock} />
      )}
      {confirming && (
        <NoteConfirmationDialog request={confirming} pending={confirm.isPending} error={confirm.error}
          onConfirm={() => confirm.mutate(confirming)} onClose={() => setConfirming(null)} />
      )}
      {versionsOf && <NoteVersionsDialog noteId={versionsOf} userId={userId} guarded={guarded} onClose={() => setVersionsOf(null)} />}
      {pdf && (
        <NotesPdfDialog type={pdf} patientId={patientId} patientName={patientName} userId={userId} guarded={guarded}
          onDownloaded={() => { setPdf(null); onFeedback('PDF disponível nos downloads.'); }} onClose={() => setPdf(null)} />
      )}
    </>
  );
}

export function ClosedNotes({ userId, access }: { userId: string; access: NotesAccess }) {
  if (access.checking) return <ListLoading />;
  if (!access.error) return <UnlockForm userId={userId} unconfirmed={access.lockFailed} refusal={access.refusal} />;
  return (
    <div className="flex flex-col items-start gap-3">
      <Alert tone="attention">{getApiError(access.error).message}</Alert>
      {needsPracticeTwoFactor(access.error)
        ? <Link to="/conta#two-factor-title" className={buttonClasses('secondary')}>Abrir segurança da conta</Link>
        : <Button variant="secondary" onClick={access.retry}>Tentar de novo</Button>}
    </div>
  );
}

// Registros de sessão na ficha (DEC-193, DEC-196, DEC-200). Aqui fica só o que atravessa a tranca: o que ela
// ainda não salvou e o salvamento em andamento.
export function PracticeNotes({ patientId, patientName, userId, readOnly, archived, onWrite }: {
  patientId: string;
  patientName: string;
  userId: string;
  // Na ficha arquivada, quem explica é o aviso da própria ficha.
  readOnly: boolean;
  archived: boolean;
  // Antes de abrir a janela de escrever, para a ficha não trocar enquanto há texto por salvar.
  onWrite: () => void;
}) {
  const client = useQueryClient();
  const access = useNotesAccess(userId);
  const { open, guarded } = access;
  const { heading, setFeedback, status } = useNotesArea(access);
  const { hash, state } = useLocation();
  // Veio da Agenda, em "Escrever registro": abre a janela já com a consulta, assim que a lista carregar.
  const [fromAgenda, setFromAgenda] = useState(() => (state as { noteFor?: PracticeNoteConsultation } | null)?.noteFor ?? null);
  const [editor, setEditor] = useState<Editor | null>(null);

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

  function changeEditor(next: Editor | null) {
    if (next && !editor) onWrite();
    setEditor(next);
  }
  const arrived = useCallback((next: Editor | null) => {
    setFromAgenda(null);
    if (next) onWrite();
    setEditor((current) => current ?? next);
  }, [onWrite]);

  useEffect(() => {
    if (hash === NOTES_HASH) heading.current?.focus();
  }, [hash, heading]);

  return (
    <section id={NOTES_HASH.slice(1)} aria-labelledby="practice-notes-title"
      className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-5">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 ref={heading} id="practice-notes-title" tabIndex={-1} className="text-sm font-semibold uppercase tracking-wide text-muted">
          Registros da sessão
        </h3>
        <p className="text-sm text-muted">Só você lê no Faísca. O texto fica criptografado no banco.</p>
      </div>
      {readOnly && !archived && (
        <Alert announce={false}>A escrita de registros está fechada para a sua conta. Você ainda pode ler e baixar os que escreveu.</Alert>
      )}
      {!open && !access.checking && unsaved && <UnsavedNotice />}
      {open ? (
        <OpenNotes patientId={patientId} patientName={patientName} userId={userId} heading={heading} readOnly={readOnly}
          writing={{ unsaved, editor, onEditor: changeEditor, fromAgenda, onArrived: arrived, save }}
          onFeedback={setFeedback} onLock={access.lock} guarded={guarded} />
      ) : <ClosedNotes userId={userId} access={access} />}
      <p role="status" className="text-sm text-primary-text empty:sr-only">{status}</p>
    </section>
  );
}
