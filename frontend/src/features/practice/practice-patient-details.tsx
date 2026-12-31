import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { fieldClasses } from '../../components/ui/field-styles';
import { todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import { useConfirmLeave, useNavigateWithoutAsking } from '../unsaved-changes/unsaved-changes-context';
import {
  archivePracticePatient, fetchPracticeLinks, practiceKey, practicePatientHref, reactivatePracticePatient, setPracticePatientLink,
  type PracticePatient,
} from './practice-api';
import { fetchPracticeFinance, formatCents, practiceFinanceHref } from './practice-finance-api';
import { NoteTag } from './practice-note-ui';
import { PracticeNotes } from './practice-notes';
import { NOTES_HASH } from './practice-notes-link';
import { PracticeLinkedRecords } from './practice-linked-records';
import { PracticePatientForm } from './practice-patient-form';
import { archivedLabel, LINK_STATUS_LABEL, linkBadgeClasses, patientInitials } from './practice-patient-ui';

function PracticeLinkForm({ userId, onSave, onCancel, pending }: {
  userId: string;
  onSave: (linkId: string) => void;
  onCancel: () => void;
  pending: boolean;
}) {
  const [linkId, setLinkId] = useState('');
  const selectRef = useRef<HTMLSelectElement>(null);
  const links = useQuery({
    queryKey: [...practiceKey(userId), 'links'],
    queryFn: ({ signal }) => fetchPracticeLinks(signal),
    retry: false,
    gcTime: 0,
  });
  useEffect(() => { if (links.isSuccess) selectRef.current?.focus(); }, [links.isSuccess]);

  return (
    <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); if (linkId && !pending) onSave(linkId); }}>
      {links.isPending && <p role="status" className="text-muted">Carregando vínculos…</p>}
      {links.isError && <Alert tone="attention">{getApiError(links.error).message}</Alert>}
      {links.isSuccess && (links.data.length ? (
        <label className="flex flex-col gap-1.5 font-medium">
          Vínculo ativo
          <select ref={selectRef} className={`min-h-11 ${fieldClasses}`} value={linkId} onChange={(event) => setLinkId(event.target.value)} required>
            <option value="">Selecione uma pessoa</option>
            {links.data.map((link) => <option key={link.id} value={link.id}>{link.name}</option>)}
          </select>
        </label>
      ) : <p className="text-muted">Você ainda não tem vínculos ativos no Faísca.</p>)}
      <div className="flex flex-wrap gap-2">
        {links.isSuccess && links.data.length > 0 && <Button type="submit" disabled={!linkId || pending}>Vincular</Button>}
        <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>Cancelar</Button>
      </div>
    </form>
  );
}

// Pagamentos da ficha: o que está a receber, de todos os meses, e o atalho para o Financeiro.
function PracticePatientPayments({ patientId, userId }: { patientId: string; userId: string }) {
  const month = todayInAppZone().slice(0, 7);
  const finance = useQuery({
    queryKey: [...practiceKey(userId), 'finance', month, patientId],
    queryFn: ({ signal }) => fetchPracticeFinance(month, patientId, signal),
    retry: false,
    gcTime: 0,
  });
  const open = finance.data?.openBalance;
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Pagamentos</h3>
        {finance.isPending && <p role="status" className="text-muted">Carregando pagamentos…</p>}
        {finance.isError && <Alert tone="attention">{getApiError(finance.error).message}</Alert>}
        {open && (open.count === 0 ? (
          <p className="text-muted">Nada a receber desta ficha.</p>
        ) : (
          <div className="flex flex-col gap-0.5">
            <p className="text-2xl font-bold tabular-nums [overflow-wrap:anywhere]">{formatCents(open.cents)}</p>
            <p className="text-sm text-muted">
              A receber em {open.count} {open.count === 1 ? 'consulta' : 'consultas'}
              {open.withoutAmount > 0 && ` (${open.withoutAmount} sem valor definido)`}.
            </p>
          </div>
        ))}
      </div>
      <Link to={practiceFinanceHref(patientId)} className={buttonClasses('secondary', 'shrink-0 self-start sm:self-center')}>
        Ver pagamentos desta ficha
      </Link>
    </section>
  );
}

export function PracticePatientDetails({ patient, userId, focusHeading, onArchived, onReactivated }: {
  patient: PracticePatient;
  userId: string;
  focusHeading: boolean;
  onArchived: () => void;
  onReactivated: () => void;
}) {
  // Arquivada, a ficha só se lê: a API recusa qualquer mudança nela e nos registros (DEC-201).
  const archived = !!patient.archivedAt;
  const showNotes = !!patient.sessionNotes || !!patient.sessionNotesReadOnly;
  const [editing, setEditing] = useState(false);
  const [showLinks, setShowLinks] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [feedback, setFeedback] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const linkRef = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const { hash, pathname } = useLocation();
  const toNotes = hash === NOTES_HASH && showNotes;
  useEffect(() => {
    if (focusHeading && !toNotes) headingRef.current?.focus();
  }, [focusHeading, toNotes]);
  const confirmLeave = useConfirmLeave();
  const navigate = useNavigateWithoutAsking();
  // Sem o endereço da ficha, buscar um nome trocaria a que está aberta e levaria junto o que foi escrito.
  function keepPatientOpen() {
    const href = practicePatientHref(patient.id);
    if (pathname !== href) navigate(href, { replace: true });
  }
  const client = useQueryClient();
  const invalidate = () => client.invalidateQueries({ queryKey: practiceKey(userId) });
  const link = useMutation({
    mutationFn: (linkId: string | null) => setPracticePatientLink(patient.id, linkId),
    onSettled: invalidate,
    onSuccess: (_, linkId) => {
      if (linkId === null) {
        client.setQueryData([...practiceKey(userId), 'patient', patient.id], {
          ...patient, linkStatus: 'UNLINKED', linkedPatientId: null,
        });
      }
      setShowLinks(false);
      setFeedback(linkId ? 'Vínculo associado à ficha.' : 'Vínculo removido da ficha.');
    },
  });
  const archive = useMutation({
    mutationFn: () => archivePracticePatient(patient.id),
    onSettled: invalidate,
    onSuccess: () => {
      if (mounted.current) {
        setConfirmArchive(false);
        onArchived();
      }
    },
  });
  const reactivate = useMutation({
    mutationFn: () => reactivatePracticePatient(patient.id),
    onSettled: invalidate,
    onSuccess: () => {
      if (!mounted.current) return;
      setFeedback('Ficha reativada.');
      // A ficha continua aberta quando a lista voltar para as ativas, e o botão que tinha o foco some.
      keepPatientOpen();
      onReactivated();
      headingRef.current?.focus();
    },
  });

  if (editing) return (
    <PracticePatientForm patient={patient} userId={userId}
      onCancel={() => { setEditing(false); requestAnimationFrame(() => editRef.current?.focus()); }}
      onSaved={() => { setEditing(false); setFeedback('Ficha salva.'); requestAnimationFrame(() => editRef.current?.focus()); }} />
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary-text">
              {patientInitials(patient.name)}
            </span>
            <div className="flex min-w-0 flex-col items-start gap-1">
              <h2 ref={headingRef} tabIndex={-1} className="min-w-0 text-2xl font-bold [overflow-wrap:anywhere]">{patient.name}</h2>
              <div className="flex flex-wrap gap-2">
                <span className={linkBadgeClasses(patient.linkStatus)}>{LINK_STATUS_LABEL[patient.linkStatus]}</span>
                {patient.archivedAt && <NoteTag>{archivedLabel(patient.archivedAt)}</NoteTag>}
              </div>
            </div>
          </div>
          {!archived && (
            <Button ref={editRef} variant="secondary" onClick={() => confirmLeave(() => { keepPatientOpen(); setEditing(true); })}>Editar ficha</Button>
          )}
        </div>
        {archived && (
          <div className="flex flex-col items-start gap-3">
            <Alert announce={false}>
              {showNotes ? 'Ficha arquivada: dá para ler e baixar. Para escrever de novo, reative a ficha.'
                : 'Ficha arquivada: só para leitura. Para mudar os dados, reative a ficha.'}
            </Alert>
            {reactivate.isError && <Alert tone="attention">{getApiError(reactivate.error).message}</Alert>}
            <Button variant="secondary" disabled={reactivate.isPending} onClick={() => reactivate.mutate()}>
              {reactivate.isPending ? 'Reativando…' : 'Reativar ficha'}
            </Button>
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Dados da ficha</h3>
          <dl className="grid gap-4 [overflow-wrap:anywhere] sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted">Contato</dt>
              <dd className={patient.contact ? 'mt-0.5' : 'mt-0.5 text-muted'}>{patient.contact ?? 'Em branco'}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Valor da sessão</dt>
              <dd className={`mt-0.5 tabular-nums ${patient.sessionFeeCents === null ? 'text-muted' : 'font-semibold'}`}>
                {patient.sessionFeeCents === null ? 'Não definido' : formatCents(patient.sessionFeeCents)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted">Observação da profissional</dt>
              <dd className={`mt-0.5 whitespace-pre-wrap ${patient.observation ? '' : 'text-muted'}`}>
                {patient.observation ?? 'Em branco'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {showNotes && (
        <PracticeNotes patientId={patient.id} patientName={patient.name} userId={userId} readOnly={!patient.sessionNotes}
          archived={archived} onWrite={keepPatientOpen} />
      )}
      <PracticePatientPayments patientId={patient.id} userId={userId} />
      <section className="flex min-w-0 flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-5">
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Compartilhado no Faísca</h3>
          {link.isError && <Alert tone="attention">{getApiError(link.error).message}</Alert>}
          {patient.linkStatus === 'ACTIVE' && patient.linkedPatientId ? (
            <PracticeLinkedRecords patientId={patient.linkedPatientId} />
          ) : (
            <p className="text-sm text-muted">
              {patient.linkStatus === 'ENDED'
                ? 'Vínculo encerrado. O acesso aos registros compartilhados terminou.'
                : 'Esta ficha ainda não está ligada a uma conta no Faísca.'}
            </p>
          )}
        </div>
        {archived ? null : patient.linkStatus === 'ACTIVE' && patient.linkedPatientId ? (
          <Button variant="ghost" className="self-start whitespace-normal px-2 text-left text-sm underline underline-offset-4" disabled={link.isPending}
            onClick={() => link.mutate(null)}>Remover vínculo da ficha</Button>
        ) : showLinks ? (
          <PracticeLinkForm userId={userId} onSave={(id) => link.mutate(id)} pending={link.isPending}
            onCancel={() => { setShowLinks(false); link.reset(); requestAnimationFrame(() => linkRef.current?.focus()); }} />
        ) : (
          <Button ref={linkRef} variant="secondary" className="self-start" onClick={() => setShowLinks(true)}>Vincular paciente</Button>
        )}
      </section>

      {!archived && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button variant="ghost" className="px-3 text-sm underline underline-offset-4" disabled={archive.isPending}
            onClick={() => confirmLeave(() => { archive.reset(); setConfirmArchive(true); })}>Arquivar ficha</Button>
          {!confirmArchive && archive.isError && <Alert tone="attention">{getApiError(archive.error).message}</Alert>}
        </div>
      )}
      <p role="status" className="text-sm text-primary-text empty:sr-only">{feedback}</p>
      {confirmArchive && (
        <Dialog title="Arquivar ficha" description="A ficha sai da lista de pacientes ativos."
          onClose={() => setConfirmArchive(false)}>
          {showNotes && <p>Os registros da sessão continuam guardados. Para ler, baixar ou reativar a ficha, use o filtro Arquivadas.</p>}
          {archive.isError && <Alert tone="attention">{getApiError(archive.error).message}</Alert>}
          <DialogFooter>
            <Button variant="secondary" disabled={archive.isPending} onClick={() => setConfirmArchive(false)}>Cancelar</Button>
            <Button disabled={archive.isPending} onClick={() => archive.mutate()}>Confirmar arquivamento</Button>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  );
}
