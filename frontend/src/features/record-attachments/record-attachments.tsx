import { useEffect, useId, useState, useRef, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from '../../components/ui/alert';
import { TextField } from '../../components/ui/text-field';
import { Button } from '../../components/ui/button';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { getApiError } from '../auth/auth-api';
import { PrivacyConsentGate } from '../auth/privacy-consent';
import { RECORD_ATTACHMENTS_ENABLED } from '../auth/privacy-version';
import { useSession } from '../auth/use-session';
import {
  normalizeSensitiveReason,
  SENSITIVE_REASON_MAX,
  SENSITIVE_REASON_SUGGESTIONS,
} from '../external-videos/external-video';
import { useAccessibility } from '../profile/use-profile';
import { useUnsavedDialog } from '../unsaved-changes/unsaved-changes-context';
import { usePatientSummary } from '../therapist/use-therapist';
import {
  ATTACHMENT_MAX_BYTES, ATTACHMENT_TYPES, attachmentPath, getAttachment, removeAttachment, uploadAttachment,
  type AttachmentDraft, type AttachmentTarget, type AttachmentStatus,
} from './record-attachments-api';

function useAttachmentStatus(target: AttachmentTarget, id: string | undefined, patientId?: string, allowed = true) {
  const { data: user } = useSession();
  const path = attachmentPath(target, id ?? '', patientId);
  return useQuery({
    queryKey: ['recordAttachment', user?.id, path],
    queryFn: ({ signal }) => getAttachment(path, signal),
    enabled: RECORD_ATTACHMENTS_ENABLED && Boolean(id) && allowed && user?.privacyAreas.recordAttachments === true,
    staleTime: 0,
    retry: false,
    refetchInterval: ({ state }) => !patientId && state.data && !['READY', 'FAILED'].includes(state.data.state) ? 3000 : false,
  });
}

const chipClasses = (selected: boolean) =>
  `min-h-11 rounded-full border px-4 text-sm transition-colors motion-reduce:transition-none ${
    selected
      ? 'border-primary bg-primary font-medium text-on-primary'
      : 'border-field-border bg-surface text-text hover:border-primary'
  }`;

function DraftPicker({ draft, onChange }: { draft: AttachmentDraft | null; onChange: (draft: AttachmentDraft | null) => void }) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const { directLanguage } = useAccessibility();
  const isGif = draft?.file.type === 'image/gif';
  const reasonLength = draft ? normalizeSensitiveReason(draft.sensitiveReason).length : 0;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-sm text-muted" id={id}>JPEG, PNG, WebP ou GIF de até 20 MB. GIFs de até 60 segundos. Confira se outras pessoas que aparecem estão de acordo.</p>
      <div className="flex min-w-0 flex-col gap-2 text-sm font-medium">
        <Button variant="secondary" className="self-start" aria-describedby={error ? `${id} ${id}-error` : id}
          onClick={() => fileInput.current?.click()}>{draft ? 'Trocar arquivo' : 'Escolher imagem ou GIF'}</Button>
        <input ref={fileInput} type="file" hidden aria-label="Arquivo de imagem ou GIF" aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id} ${id}-error` : id} accept={ATTACHMENT_TYPES.join(',')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (!ATTACHMENT_TYPES.includes(file.type) || !file.size || file.size > ATTACHMENT_MAX_BYTES) {
              setError('Escolha uma imagem ou GIF de até 20 MB.');
              onChange(null);
              event.target.value = '';
              return;
            }
            setError('');
            onChange({
              file,
              caption: draft?.caption ?? '',
              sensitive: draft?.sensitive ?? false,
              sensitiveReason: draft?.sensitiveReason ?? '',
            });
          }} />
      </div>
      {error && <div id={`${id}-error`}><Alert tone="attention">{error}</Alert></div>}
      {draft && <>
        <p className="break-all text-sm text-muted">Arquivo selecionado: {draft.file.name}</p>
        <TextField label="Legenda (opcional)" maxLength={120}
          value={draft.caption} onChange={(event) => onChange({ ...draft, caption: event.target.value })} />
        <div className="flex flex-col gap-3 rounded-md border border-border bg-bg p-3">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 shrink-0 accent-primary"
              checked={draft.sensitive}
              onChange={(event) => {
                const checked = event.target.checked;
                onChange({ ...draft, sensitive: checked, sensitiveReason: checked ? draft.sensitiveReason : '' });
              }}
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">Pôr aviso de conteúdo sensível</span>
              <span className="text-sm text-muted">
                {directLanguage
                  ? `${isGif ? 'O GIF' : 'A imagem'} fica escondid${isGif ? 'o' : 'a'} até alguém tocar em "Ver mesmo assim". Vale para você e para a profissional.`
                  : `${isGif ? 'O GIF' : 'A imagem'} fica escondid${isGif ? 'o' : 'a'} até alguém tocar em "Ver mesmo assim", para você e para a profissional. Bom para rever o registro sem surpresa.`}
              </span>
            </span>
          </label>
          {draft.sensitive && (
            <div className="flex flex-col gap-2">
              <TextField
                label="Motivo do aviso (opcional)"
                maxLength={SENSITIVE_REASON_MAX}
                hint={`Até ${SENSITIVE_REASON_MAX} caracteres. ${reasonLength} de ${SENSITIVE_REASON_MAX}.`}
                value={draft.sensitiveReason}
                onChange={(event) => onChange({ ...draft, sensitiveReason: event.target.value })}
              />
              <fieldset className="flex flex-col gap-1.5">
                <legend className="mb-1.5 text-sm text-muted">Sugestões (toque para usar)</legend>
                <div className="flex flex-wrap gap-2">
                  {SENSITIVE_REASON_SUGGESTIONS.map((suggestion) => {
                    const selected = draft.sensitiveReason.trim() === suggestion;
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onChange({ ...draft, sensitiveReason: selected ? '' : suggestion })}
                        className={chipClasses(selected)}
                      >
                        {suggestion}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          )}
        </div>
        <Button variant="ghost" className="self-start" onClick={() => { onChange(null); setError(''); if (fileInput.current) fileInput.current.value = ''; }}>Retirar arquivo selecionado</Button>
      </>}
    </div>
  );
}

export function AttachmentDraftField({ target, sourceId, draft, onChange }: {
  target: AttachmentTarget; sourceId?: string; draft: AttachmentDraft | null; onChange: (draft: AttachmentDraft | null) => void;
}) {
  const { data: user } = useSession();
  const existing = useAttachmentStatus(target, sourceId);
  const [consent, setConsent] = useState(false);
  if (!RECORD_ATTACHMENTS_ENABLED) return null;
  const allowed = user?.privacyAreas.recordAttachments === true;
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3">
      <h3 className="font-medium">Imagem ou GIF (opcional)</h3>
      <p className="text-sm text-muted">O arquivo será enviado quando você salvar o registro.</p>
      {!allowed ? <Button variant="secondary" className="self-start" onClick={() => setConsent(true)}>Adicionar imagem ou GIF</Button>
        : sourceId && (existing.isPending || existing.isError) ? <p className="text-sm text-muted">{existing.isError ? 'Não foi possível conferir o anexo.' : 'Conferindo o anexo…'}</p>
          : existing.data && existing.data.state !== 'FAILED' ? <p className="text-sm text-muted">Este registro já tem um anexo. Você pode vê-lo ou removê-lo no cartão do registro.</p>
            : <DraftPicker draft={draft} onChange={onChange} />}
      {consent && createPortal(<div onSubmit={(event) => event.stopPropagation()}><Dialog title="Imagens e GIFs" onClose={() => setConsent(false)}>
        {allowed ? <Button onClick={() => setConsent(false)}>Continuar</Button>
          : <PrivacyConsentGate area="recordAttachments" onCancel={() => setConsent(false)} />}
      </Dialog></div>, document.body)}
    </section>
  );
}

function AttachmentViewer({ path, attachment }: { path: string; attachment: AttachmentStatus }) {
  const [revealed, setRevealed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const revealButton = useRef<HTMLButtonElement>(null);
  const hideButton = useRef<HTMLButtonElement>(null);
  const { reducedMotion, directLanguage } = useAccessibility();
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const update = () => { setSystemReduced(media.matches); setPlaying(false); };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const canPlay = !reducedMotion && !systemReduced;
  const sensitive = attachment.sensitive === true;
  const label = attachment.isGif ? 'GIF' : 'Imagem';

  if (sensitive && !revealed) {
    return (
      <div className="flex min-w-0 flex-col gap-2 rounded-md border border-dashed border-field-border bg-bg p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">Conteúdo sensível</span>
          <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-text">
            {label}
          </span>
        </div>
        {attachment.sensitiveReason && (
          <p className="text-sm break-words">
            Motivo: <bdi dir="auto">{attachment.sensitiveReason}</bdi>
          </p>
        )}
        <p className="text-xs leading-relaxed text-muted">
          {directLanguage
            ? `${attachment.isGif ? 'O GIF' : 'A imagem'} está escondid${attachment.isGif ? 'o' : 'a'}. Toque em "Ver mesmo assim" para mostrar.`
            : `${attachment.isGif ? 'O GIF' : 'A imagem'} está escondid${attachment.isGif ? 'o' : 'a'}. Você escolhe se quer ver agora.`}
        </p>
        <Button
          ref={revealButton}
          type="button"
          variant="secondary"
          className="self-start"
          onClick={() => {
            setRevealed(true);
            setPlaying(false);
            setError(false);
            requestAnimationFrame(() => hideButton.current?.focus());
          }}
        >
          Ver mesmo assim
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {attachment.caption && <p className="break-words text-sm text-muted">{attachment.caption}</p>}
      {playing && canPlay
        ? <video className="max-h-96 w-full rounded-md bg-bg object-contain" controls playsInline muted
            preload="none" aria-label="GIF do registro" src={`/api${path}/play`} onError={() => setError(true)} />
        : <img className="max-h-96 w-full rounded-md object-contain" loading="lazy" src={`/api${path}/image`}
            alt={attachment.caption || (attachment.isGif ? 'Primeira imagem do GIF' : 'Imagem anexada ao registro')}
            onError={() => setError(true)} />}
      {attachment.isGif && canPlay && <Button variant="secondary" className="self-start"
        onClick={() => { setPlaying(!playing); setError(false); }}>
        {playing ? 'Ver imagem estática' : 'Abrir reprodutor do GIF'}
      </Button>}
      {attachment.isGif && !canPlay && <p className="text-sm text-muted">Imagem estática. As animações estão desligadas.</p>}
      {sensitive && (
        <Button
          ref={hideButton}
          type="button"
          variant="ghost"
          className="self-start"
          onClick={() => {
            setRevealed(false);
            setPlaying(false);
            setError(false);
            requestAnimationFrame(() => revealButton.current?.focus());
          }}
        >
          Ocultar de novo
        </Button>
      )}
      {error && <Alert tone="attention">Não foi possível abrir o anexo. Tente novamente mais tarde.</Alert>}
    </div>
  );
}

function AttachmentPanel({ target, id, patientId, canChange, permitted = true }: {
  target: AttachmentTarget; id: string; patientId?: string; canChange: boolean; permitted?: boolean;
}) {
  const { data: user } = useSession();
  const allowed = user?.privacyAreas.recordAttachments === true;
  const path = attachmentPath(target, id, patientId);
  const query = useAttachmentStatus(target, id, patientId, permitted);
  const client = useQueryClient();
  const [dialog, setDialog] = useState<'upload' | 'remove' | null>(null);
  const [draft, setDraft] = useState<AttachmentDraft | null>(null);
  const guardedUpload = useUnsavedDialog([draft && [draft.file.name, draft.file.size, draft.file.lastModified, draft.caption, draft.sensitive, draft.sensitiveReason]], () => {
    setDialog(null);
    setDraft(null);
  });
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ['recordAttachment', user?.id, path] });
    setDialog(null);
    setDraft(null);
  };
  const upload = useMutation({ mutationFn: (file: AttachmentDraft) => uploadAttachment(path, file), onSuccess: refresh,
    onError: () => client.invalidateQueries({ queryKey: ['recordAttachment', user?.id, path] }) });
  const remove = useMutation({ mutationFn: () => removeAttachment(path), onSuccess: refresh });

  const attachment = allowed && permitted && !query.isError && (!patientId || !query.isFetching) ? query.data : null;
  if (patientId && attachment?.state !== 'READY') return null;
  if (!attachment && !canChange) return null;
  const busy = attachment && !['READY', 'FAILED'].includes(attachment.state);
  const canAdd = canChange && (!allowed || (!query.isPending && !query.isError && (!attachment || attachment.state === 'FAILED')));
  function submit(event: FormEvent) {
    event.preventDefault();
    if (draft) upload.mutate(draft);
  }

  return (
    <section className="flex min-w-0 flex-col gap-2 border-t border-border pt-3">
      <h3 className="text-sm font-medium">Imagem ou GIF</h3>
      {attachment?.state === 'READY' && <AttachmentViewer key={attachment.id} path={path} attachment={attachment} />}
      {busy && <p role="status" className="text-sm text-muted">Preparando o GIF…</p>}
      {attachment?.state === 'FAILED' && <Alert tone="attention">Não foi possível preparar o GIF. Se ainda estiver no prazo, envie outro arquivo.</Alert>}
      {!patientId && query.isError && <Alert tone="attention">Não foi possível conferir o anexo.</Alert>}
      {canAdd && <Button variant="secondary" className="self-start"
        onClick={() => { upload.reset(); setDraft(null); setDialog('upload'); }}>
        {attachment?.state === 'FAILED' ? 'Enviar outro arquivo' : 'Adicionar imagem ou GIF'}
      </Button>}
      {!patientId && attachment && (canChange || attachment.state === 'FAILED') && attachment.state !== 'UPLOADING' && <Button variant="ghost" className="self-start"
        onClick={() => { remove.reset(); setDialog('remove'); }}>Remover anexo</Button>}
      {dialog === 'upload' && <Dialog title="Adicionar imagem ou GIF" preventClose={upload.isPending} {...guardedUpload}>
        {allowed ? <form onSubmit={submit} className="flex flex-col gap-3">
          <fieldset disabled={upload.isPending} className="min-w-0"><DraftPicker draft={draft} onChange={setDraft} /></fieldset>
          {upload.isError && <Alert tone="attention">{getApiError(upload.error).message}</Alert>}
          <DialogFooter>
            <Button variant="secondary" disabled={upload.isPending} onClick={guardedUpload.onClose}>Cancelar</Button>
            <Button type="submit" disabled={!draft || upload.isPending}>{upload.isPending ? 'Enviando…' : 'Anexar arquivo'}</Button>
          </DialogFooter>
        </form> : <PrivacyConsentGate area="recordAttachments" onCancel={() => setDialog(null)} />}
      </Dialog>}
      {dialog === 'remove' && <Dialog title="Remover anexo?" preventClose={remove.isPending} description="A imagem ou GIF e a legenda serão removidos do registro." onClose={() => { if (!remove.isPending) setDialog(null); }}>
        {remove.isError && <Alert tone="attention">{getApiError(remove.error).message}</Alert>}
        <DialogFooter>
          <Button variant="secondary" disabled={remove.isPending} onClick={() => setDialog(null)}>Cancelar</Button>
          <Button disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending ? 'Removendo…' : 'Remover anexo'}</Button>
        </DialogFooter>
      </Dialog>}
    </section>
  );
}

function ProfessionalAttachment({ target, id, patientId }: { target: AttachmentTarget; id: string; patientId: string }) {
  const summary = usePatientSummary(patientId);
  const areas = summary.data?.access.sharedAreas ?? [];
  const permitted = !summary.isError && (target === 'thought'
    ? areas.includes('THOUGHT_RECORDS') && areas.includes('THOUGHT_ATTACHMENTS')
    : areas.includes('TENSION_EPISODES') && areas.includes('TENSION_ATTACHMENTS'));
  if (!permitted) return null;
  return <AttachmentPanel target={target} id={id} patientId={patientId} canChange={false} />;
}

export function RecordAttachment({ target, id, patientId, readOnly, canChange }: {
  target: AttachmentTarget; id: string; patientId?: string; readOnly?: boolean; canChange: boolean;
}) {
  if (!RECORD_ATTACHMENTS_ENABLED) return null;
  if (readOnly) return patientId ? <ProfessionalAttachment target={target} id={id} patientId={patientId} /> : null;
  return <AttachmentPanel target={target} id={id} canChange={canChange} />;
}
