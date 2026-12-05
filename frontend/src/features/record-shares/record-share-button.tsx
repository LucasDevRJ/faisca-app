import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { fieldClasses } from '../../components/ui/field-styles';
import { useSession } from '../auth/use-session';
import type { LinkedRecordType } from '../record-links/record-links-api';
import { createRecordShare, fetchShareRecipients, type ShareRecipient } from './record-shares-api';

const SHARE_TEXT = 'Você recebeu um link do Faísca.';
const BLOCKED_MESSAGE = {
  AREA_NOT_SHARED: 'Área ainda não liberada',
  PRIVACY_REQUIRED: 'Falta aceite de privacidade',
  OUTSIDE_PERIOD: 'A psiquiatra pode abrir registros até a data de hoje',
};

type RecordShareProps = { recordType: LinkedRecordType; recordId: string };

export function RecordShareButton({ label = 'Compartilhar registro', ...record }: RecordShareProps & { label?: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!open && restoreFocus.current) {
      restoreFocus.current = false;
      button.current?.focus();
    }
  }, [open]);

  return (
    <>
      <Button ref={button} variant="secondary" className="self-start" onClick={() => setOpen(true)}>{label}</Button>
      {open && <RecordShareDialog {...record} onClose={() => { restoreFocus.current = true; setOpen(false); }} />}
    </>
  );
}

function RecordShareDialog({ recordType, recordId, onClose }: RecordShareProps & { onClose: () => void }) {
  const { data: user } = useSession();
  const [recipient, setRecipient] = useState<ShareRecipient | null>(null);
  const [status, setStatus] = useState('');
  const [sharing, setSharing] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copyManually, setCopyManually] = useState(false);
  const copyField = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (copyManually) copyField.current?.focus();
  }, [copyManually]);
  const recipients = useQuery({
    queryKey: ['record-share-recipients', user?.id, recordType, recordId],
    queryFn: ({ signal }) => fetchShareRecipients(recordType, recordId, signal),
    gcTime: 0,
    retry: false,
  });
  const prepared = useMutation({ mutationFn: (linkId: string) => createRecordShare(recordType, recordId, linkId) });
  const url = prepared.data ? new URL(`/r/${encodeURIComponent(prepared.data)}`, window.location.origin).href : '';
  const payload = { text: SHARE_TEXT, url };
  const canShare = Boolean(url) && typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(payload));
  const textToCopy = `${SHARE_TEXT}\n${url}`;
  const selectingUnavailable = prepared.isPending || sharing || copying;

  function selectRecipient(next: ShareRecipient) {
    if (selectingUnavailable) return;
    setRecipient(next);
    setStatus('');
    setCopyManually(false);
    prepared.mutate(next.linkId);
  }

  async function share() {
    if (!url || sharing || copying) return;
    setSharing(true);
    setStatus('');
    try {
      await navigator.share(payload);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setStatus('Não foi possível abrir o menu. Você pode copiar a mensagem.');
      }
    } finally {
      setSharing(false);
    }
  }

  async function copy() {
    if (sharing || copying) return;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopyManually(false);
      setStatus('Mensagem e link copiados.');
    } catch {
      setCopyManually(true);
      setStatus('Selecione e copie o texto no campo abaixo.');
    } finally {
      setCopying(false);
    }
  }

  return (
    <Dialog title="Compartilhar registro" description="Envie um link para a profissional que você escolher. Ela precisa entrar no Faísca e já ter acesso a esta área." onClose={onClose}>
      {recipients.isPending && <p role="status" className="text-muted">Carregando profissionais…</p>}
      {recipients.isError && (
        <Alert tone="attention">
          <p>Não foi possível carregar as profissionais disponíveis.</p>
          <Button variant="secondary" className="mt-2" onClick={() => void recipients.refetch()}>Tentar de novo</Button>
        </Alert>
      )}
      {recipients.data?.length === 0 && (
        <p className="text-muted">Você ainda não tem profissional vinculada. Você pode conferir seus vínculos em Conta.</p>
      )}
      {recipients.data && recipients.data.length > 0 && (
        <fieldset className="flex min-w-0 flex-col gap-2" aria-disabled={selectingUnavailable || undefined}>
          <legend className="mb-2 font-semibold">Quem vai receber?</legend>
          {recipients.data.map((option) => (
            <label key={option.linkId} className="flex min-h-11 min-w-0 items-start gap-3 rounded-md border border-border p-3 has-checked:border-primary has-checked:bg-primary/10">
              <input
                type="radio"
                name="record-share-recipient"
                className="mt-1 size-4 shrink-0 accent-primary"
                disabled={option.blockedReason !== null}
                checked={recipient?.linkId === option.linkId}
                onChange={() => selectRecipient(option)}
              />
              <span className="min-w-0 break-words">
                <span className="block font-medium">{option.name}</span>
                <span className="block text-sm text-muted">{option.kind === 'PSIQUIATRIA' ? 'Psiquiatra' : 'Psicóloga'}</span>
                {option.blockedReason && <span className="block text-sm text-muted">{BLOCKED_MESSAGE[option.blockedReason]}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {prepared.isPending && <p role="status" className="text-muted">Preparando o link…</p>}
      {prepared.isError && recipient && (
        <Alert tone="attention">
          <p>Não foi possível preparar o link. Confira se a profissional ainda tem acesso a esta área.</p>
          <Button variant="secondary" className="mt-2" onClick={() => selectRecipient(recipient)}>Tentar de novo</Button>
        </Alert>
      )}
      {url && (
        <div className="flex min-w-0 flex-col gap-2">
          <div className="rounded-md border border-border bg-bg p-3">
            <p className="font-semibold">Mensagem que será compartilhada</p>
            <p>{SHARE_TEXT}</p>
            <p className="break-all text-sm text-muted">{url}</p>
          </div>
          {copyManually && (
            <label className="flex min-w-0 flex-col gap-1">
              Mensagem e link
              <textarea ref={copyField} className={`${fieldClasses} py-2`} rows={4} value={textToCopy} readOnly onFocus={(event) => event.currentTarget.select()} />
            </label>
          )}
          <p role="status" className="text-sm text-muted empty:sr-only">{status}</p>
        </div>
      )}
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>Fechar</Button>
        {url && <Button variant={canShare ? 'secondary' : 'primary'} aria-disabled={copying || sharing} onClick={() => void copy()}>Copiar mensagem e link</Button>}
        {canShare && <Button className="col-span-2" aria-disabled={sharing || copying} onClick={() => void share()}>Abrir menu de envio</Button>}
      </DialogFooter>
    </Dialog>
  );
}
