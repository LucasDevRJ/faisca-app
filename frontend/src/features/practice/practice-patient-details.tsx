import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { fieldClasses } from '../../components/ui/field-styles';
import { todayInAppZone } from '../activities/week';
import { getApiError } from '../auth/auth-api';
import {
  archivePracticePatient, fetchPracticeLinks, practiceKey, setPracticePatientLink, type PracticePatient,
} from './practice-api';
import { fetchPracticeFinance, formatCents, practiceFinanceHref } from './practice-finance-api';
import { PracticeLinkedRecords } from './practice-linked-records';
import { PracticePatientForm } from './practice-patient-form';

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
    <section className="flex min-w-0 flex-col gap-2 border-t border-border pt-4">
      <h3 className="text-lg font-semibold">Pagamentos</h3>
      {finance.isPending && <p role="status" className="text-muted">Carregando pagamentos…</p>}
      {finance.isError && <Alert tone="attention">{getApiError(finance.error).message}</Alert>}
      {open && (open.count === 0
        ? <p className="text-muted">Nada a receber desta ficha.</p>
        : <p>
          A receber: <strong className="tabular-nums">{formatCents(open.cents)}</strong>
          {' '}em {open.count} {open.count === 1 ? 'consulta' : 'consultas'}
          {open.withoutAmount > 0 && ` (${open.withoutAmount} sem valor definido)`}.
        </p>)}
      <Link to={practiceFinanceHref(patientId)}
        className="inline-flex min-h-11 items-center self-start text-primary-text underline underline-offset-4">
        Ver pagamentos desta ficha
      </Link>
    </section>
  );
}

export function PracticePatientDetails({ patient, userId, focusHeading, onArchived }: {
  patient: PracticePatient;
  userId: string;
  focusHeading: boolean;
  onArchived: () => void;
}) {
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
  useEffect(() => {
    if (focusHeading) headingRef.current?.focus();
  }, [focusHeading]);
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

  if (editing) return (
    <PracticePatientForm patient={patient} userId={userId}
      onCancel={() => { setEditing(false); requestAnimationFrame(() => editRef.current?.focus()); }}
      onSaved={() => { setEditing(false); setFeedback('Ficha salva.'); requestAnimationFrame(() => editRef.current?.focus()); }} />
  );

  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 ref={headingRef} tabIndex={-1} className="min-w-0 text-2xl font-bold [overflow-wrap:anywhere]">{patient.name}</h2>
        <Button ref={editRef} variant="secondary" onClick={() => setEditing(true)}>Editar ficha</Button>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-2">
          <h3 className="text-lg font-semibold">Dados da ficha</h3>
          <dl className="grid gap-2 [overflow-wrap:anywhere]">
            <div><dt className="text-sm text-muted">Contato</dt><dd>{patient.contact ?? 'Em branco'}</dd></div>
            <div><dt className="text-sm text-muted">Observação da profissional</dt><dd className="whitespace-pre-wrap">{patient.observation ?? 'Em branco'}</dd></div>
            <div><dt className="text-sm text-muted">Valor da sessão</dt>
              <dd className="tabular-nums">{patient.sessionFeeCents === null ? 'Não definido' : formatCents(patient.sessionFeeCents)}</dd></div>
          </dl>
        </section>
        <section className="flex min-w-0 flex-col gap-2 border-t border-border pt-4 sm:border-s sm:border-t-0 sm:ps-4 sm:pt-0">
          <h3 className="text-lg font-semibold">Compartilhado no Faísca</h3>
          {link.isError && <Alert tone="attention">{getApiError(link.error).message}</Alert>}
          {patient.linkStatus === 'ACTIVE' && patient.linkedPatientId ? (
            <>
              <p className="text-sm font-medium text-primary-text">Vínculo ativo</p>
              <PracticeLinkedRecords patientId={patient.linkedPatientId} />
              <Button variant="ghost" className="self-start whitespace-normal text-left" disabled={link.isPending}
                onClick={() => link.mutate(null)}>Remover vínculo da ficha</Button>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-muted">{patient.linkStatus === 'ENDED' ? 'Vínculo encerrado' : 'Sem vínculo'}</p>
              {patient.linkStatus === 'ENDED' && <p className="text-sm text-muted">O acesso aos registros compartilhados terminou.</p>}
              {showLinks ? <PracticeLinkForm userId={userId} onSave={(id) => link.mutate(id)} pending={link.isPending}
                onCancel={() => { setShowLinks(false); link.reset(); requestAnimationFrame(() => linkRef.current?.focus()); }} />
                : <Button ref={linkRef} variant="secondary" className="self-start" onClick={() => setShowLinks(true)}>Vincular paciente</Button>}
            </>
          )}
        </section>
      </div>
      <PracticePatientPayments patientId={patient.id} userId={userId} />
      <div className="border-t border-border pt-2">
        <Button variant="ghost" disabled={archive.isPending}
          onClick={() => { archive.reset(); setConfirmArchive(true); }}>Arquivar ficha</Button>
        {!confirmArchive && archive.isError && <Alert tone="attention">{getApiError(archive.error).message}</Alert>}
      </div>
      <p role="status" className="text-sm text-primary-text empty:sr-only">{feedback}</p>
      {confirmArchive && (
        <Dialog title="Arquivar ficha" description="A ficha sai da lista de pacientes ativos."
          onClose={() => setConfirmArchive(false)}>
          {archive.isError && <Alert tone="attention">{getApiError(archive.error).message}</Alert>}
          <DialogFooter>
            <Button variant="secondary" disabled={archive.isPending} onClick={() => setConfirmArchive(false)}>Cancelar</Button>
            <Button disabled={archive.isPending} onClick={() => archive.mutate()}>Confirmar arquivamento</Button>
          </DialogFooter>
        </Dialog>
      )}
    </section>
  );
}
