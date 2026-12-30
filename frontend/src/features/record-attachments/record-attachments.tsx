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
  ACTIVITY_GIF_MAX_BYTES, ATTACHMENT_MAX_BYTES, ATTACHMENT_TYPES, MAX_RECORD_ATTACHMENTS, attachmentPath, getAttachment, getAttachmentCaption, getActivityPhotoAttachments, removeAttachment, uploadAttachments,
  type AttachmentDraft, type AttachmentTarget, type AttachmentStatus,
} from './record-attachments-api';
import { ACTIVITY_VIDEOS_ENABLED } from '../actions/action-video-api';

function useAttachmentStatus(target: AttachmentTarget, id: string | undefined, patientId?: string, allowed = true) {
  const { data: user } = useSession();
  const path = attachmentPath(target, id ?? '', patientId);
  return useQuery({
    queryKey: ['recordAttachment', user?.id, path],
    queryFn: ({ signal }) => getAttachment(path, signal),
    enabled: (target === 'activity' ? ACTIVITY_VIDEOS_ENABLED && user?.privacyAreas.activityVideos === true
      : RECORD_ATTACHMENTS_ENABLED && user?.privacyAreas.recordAttachments === true) && Boolean(id) && allowed,
    staleTime: 0,
    retry: false,
    refetchInterval: ({ state }) => !patientId && state.data?.some((item) => !['READY', 'FAILED'].includes(item.state)) ? 3000 : false,
  });
}

const chipClasses = (selected: boolean) =>
  `min-h-11 rounded-full border px-4 text-sm transition-colors motion-reduce:transition-none ${
    selected
      ? 'border-primary bg-primary font-medium text-on-primary'
      : 'border-field-border bg-surface text-text hover:border-primary'
  }`;

function formatAttachmentSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024).toLocaleString('pt-BR')} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

function DraftPicker({ drafts, onChange, occupied = 0, activity = false, photosAllowed = true, gifsAllowed = true }: {
  drafts: AttachmentDraft[]; onChange: (drafts: AttachmentDraft[]) => void; occupied?: number;
  activity?: boolean; photosAllowed?: boolean; gifsAllowed?: boolean;
}) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const room = Math.max(0, MAX_RECORD_ATTACHMENTS - occupied - drafts.length);
  const types = ATTACHMENT_TYPES.filter((type) => type === 'image/gif' ? gifsAllowed : photosAllowed);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm text-muted" id={id}>
        {activity ? `${photosAllowed ? 'JPEG, PNG ou WebP de até 20 MB.' : ''}${gifsAllowed ? ' GIFs de até 100 MB e 60 segundos.' : ''}` : 'JPEG, PNG, WebP ou GIF de até 20 MB. GIFs de até 60 segundos.'} Confira se outras pessoas que aparecem estão de acordo.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" aria-describedby={error ? `${id} ${id}-error` : id} disabled={!room || !types.length}
          onClick={() => fileInput.current?.click()}>{activity && !gifsAllowed ? 'Adicionar fotos' : activity && !photosAllowed ? 'Adicionar GIFs' : 'Adicionar imagens ou GIFs'}</Button>
        <span role="status" className="text-sm text-muted">{occupied + drafts.length} de {MAX_RECORD_ATTACHMENTS} anexos</span>
      </div>
      <input ref={fileInput} type="file" multiple hidden aria-label="Arquivos de imagem ou GIF" aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id} ${id}-error` : id} accept={types.join(',')}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          const accepted: AttachmentDraft[] = [];
          const problems: string[] = [];
          for (const file of files) {
            const maxBytes = activity && file.type === 'image/gif' ? ACTIVITY_GIF_MAX_BYTES : ATTACHMENT_MAX_BYTES;
            if (!types.includes(file.type) || !file.size || file.size > maxBytes) {
              problems.push(`${file.name}: formato ou tamanho inválido.`);
            } else if (accepted.length >= room) {
              problems.push(`${file.name}: limite de 10 anexos.`);
            } else {
              accepted.push({ key: crypto.randomUUID(), file, caption: '', sensitive: false, sensitiveReason: '' });
            }
          }
          setError(problems.join(' '));
          onChange([...drafts, ...accepted]);
        }} />
      {error && <div id={`${id}-error`} className="break-words"><Alert tone="attention">{error}</Alert></div>}
      {drafts.map((draft) => (
        <div key={draft.key} className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <DraftThumbnail draft={draft} />
              <div className="min-w-0"><p className="break-all text-sm font-medium">{draft.file.name}</p>
                <p className="text-xs text-muted">{draft.file.type === 'image/gif' ? 'GIF' : 'Imagem'} · {formatAttachmentSize(draft.file.size)}</p></div>
            </div>
            <Button variant="ghost" aria-label={`Remover ${draft.file.name}`} onClick={() => onChange(drafts.filter((item) => item.key !== draft.key))}>Remover</Button>
          </div>
          {draft.sensitive && <p className="text-sm text-muted">Com aviso de conteúdo sensível</p>}
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary-text" aria-label={`Opções de ${draft.file.name}`}>Opções do anexo</summary>
            <div className="mt-3"><DraftOptions draft={draft} onChange={(next) => onChange(drafts.map((item) => item.key === next.key ? next : item))} /></div>
          </details>
        </div>
      ))}
    </div>
  );
}

function DraftThumbnail({ draft }: { draft: AttachmentDraft }) {
  const image = useRef<HTMLImageElement>(null);
  const canPreview = !draft.sensitive && draft.file.type !== 'image/gif' && typeof URL.createObjectURL === 'function';
  useEffect(() => {
    if (!canPreview || !image.current) return;
    const url = URL.createObjectURL(draft.file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [canPreview, draft.file]);
  return canPreview
    ? <img ref={image} alt="" className="size-12 shrink-0 rounded-md border border-border object-cover" />
    : <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border bg-bg text-xs text-muted">{draft.sensitive ? 'Aviso' : draft.file.type === 'image/gif' ? 'GIF' : 'IMG'}</span>;
}

function DraftOptions({ draft, onChange }: { draft: AttachmentDraft; onChange: (draft: AttachmentDraft) => void }) {
  const { directLanguage } = useAccessibility();
  const isGif = draft.file.type === 'image/gif';
  const reasonLength = normalizeSensitiveReason(draft.sensitiveReason).length;
  return (
    <div className="flex min-w-0 flex-col gap-2">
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
    </div>
  );
}

export function AttachmentDraftField({ target, sourceId, draft, onChange }: {
  target: AttachmentTarget; sourceId?: string; draft: AttachmentDraft[]; onChange: (draft: AttachmentDraft[]) => void;
}) {
  const { data: user } = useSession();
  const existing = useAttachmentStatus(target, sourceId);
  const [consent, setConsent] = useState(false);
  if (!RECORD_ATTACHMENTS_ENABLED) return null;
  const allowed = user?.privacyAreas.recordAttachments === true;
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3">
      <h3 className="font-medium">Imagens e GIFs (opcional)</h3>
      <p className="text-sm text-muted">Os arquivos serão enviados quando você salvar o registro.</p>
      {!allowed ? <Button variant="secondary" className="self-start" onClick={() => setConsent(true)}>Adicionar imagem ou GIF</Button>
        : sourceId && (existing.isPending || existing.isError) ? <p className="text-sm text-muted">{existing.isError ? 'Não foi possível conferir o anexo.' : 'Conferindo o anexo…'}</p>
          : <DraftPicker drafts={draft} onChange={onChange} occupied={existing.data?.length ?? 0} />}
      {consent && createPortal(<div onSubmit={(event) => event.stopPropagation()}><Dialog title="Imagens e GIFs" onClose={() => setConsent(false)}>
        {allowed ? <Button onClick={() => setConsent(false)}>Continuar</Button>
          : <PrivacyConsentGate area="recordAttachments" onCancel={() => setConsent(false)} />}
      </Dialog></div>, document.body)}
    </section>
  );
}

type MediaViewerProps = {
  path: string; attachment: AttachmentStatus; activityPhoto?: boolean; fullSize?: boolean; onExpand?: () => void;
};

function VisibleMedia({ path, attachment, activityPhoto = false, fullSize = false, onExpand }: MediaViewerProps) {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [revealedCaption, setRevealedCaption] = useState('');
  const [captionError, setCaptionError] = useState(false);
  const { reducedMotion } = useAccessibility();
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
  const caption = sensitive ? revealedCaption : attachment.caption;
  const image = <img className={fullSize ? 'max-h-[65vh] w-full rounded-md object-contain' : 'aspect-square w-full rounded-md object-cover'}
    loading="lazy" src={`/api${path}${activityPhoto ? fullSize ? '?size=full' : '?size=thumb' : '/image'}`}
    alt={caption || (attachment.isGif ? 'Primeira imagem do GIF' : 'Imagem anexada ao registro')}
    onError={() => setError(true)} />;
  useEffect(() => {
    if (!sensitive) return;
    const controller = new AbortController();
    void getAttachmentCaption(path, controller.signal).then((value) => {
      if (!controller.signal.aborted) setRevealedCaption(value);
    }).catch(() => { if (!controller.signal.aborted) setCaptionError(true); });
    return () => controller.abort();
  }, [path, sensitive]);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {caption && <p className="break-words text-sm text-muted">{caption}</p>}
      {playing && canPlay
        ? <video className="max-h-96 w-full rounded-md bg-bg object-contain" controls playsInline muted
            preload="none" aria-label="GIF do registro" src={`/api${path}/play`} onError={() => setError(true)} />
        : attachment.posterAvailable === false
          ? <p className="rounded-md bg-bg p-3 text-sm text-muted">GIF sem miniatura</p>
          : fullSize ? image : <button type="button" className="cursor-zoom-in rounded-md" onClick={onExpand} aria-label={attachment.isGif ? 'Ampliar imagem do GIF' : 'Ampliar imagem'}>{image}</button>}
      {!fullSize && attachment.posterAvailable === false && onExpand &&
        <Button variant="secondary" className="self-start" onClick={onExpand}>Ampliar GIF</Button>}
      {attachment.isGif && canPlay && <Button variant="secondary" className="self-start"
        onClick={() => { setPlaying(!playing); setError(false); }}>
        {playing ? attachment.posterAvailable === false ? 'Fechar reprodutor' : 'Ver imagem estática' : 'Abrir reprodutor do GIF'}
      </Button>}
      {attachment.isGif && !canPlay && <p className="text-sm text-muted">As animações estão desligadas.</p>}
      {error && <Alert tone="attention">Não foi possível abrir o anexo. Tente novamente mais tarde.</Alert>}
      {captionError && <Alert tone="attention">Não foi possível abrir a legenda.</Alert>}
    </div>
  );
}

function AttachmentViewer({ revealed, onRevealChange, ...media }: MediaViewerProps & {
  revealed: boolean; onRevealChange: (revealed: boolean) => void;
}) {
  const { attachment } = media;
  const { directLanguage } = useAccessibility();
  const revealButton = useRef<HTMLButtonElement>(null);
  const hideButton = useRef<HTMLButtonElement>(null);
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
            onRevealChange(true);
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
      <VisibleMedia {...media} />
      {sensitive && (
        <Button
          ref={hideButton}
          type="button"
          variant="ghost"
          className="self-start"
          onClick={() => {
            onRevealChange(false);
            requestAnimationFrame(() => revealButton.current?.focus());
          }}
        >
          Ocultar de novo
        </Button>
      )}
    </div>
  );
}

function AttachmentPanel({ target, id, patientId, canChange, canRemove = canChange, permitted = true, photosPermitted = false }: {
  target: AttachmentTarget; id: string; patientId?: string; canChange: boolean; canRemove?: boolean; permitted?: boolean; photosPermitted?: boolean;
}) {
  const { data: user } = useSession();
  const activity = target === 'activity';
  const photoOnly = activity && !ACTIVITY_VIDEOS_ENABLED;
  const addLabel = photoOnly ? 'Adicionar fotos' : 'Adicionar imagens ou GIFs';
  const privacyArea = activity ? 'activityVideos' : 'recordAttachments';
  const allowed = (!activity || ACTIVITY_VIDEOS_ENABLED) && user?.privacyAreas[privacyArea] === true;
  const photosAllowed = activity && photosPermitted && user?.privacyAreas.activityPhotos === true;
  const path = attachmentPath(target, id, patientId);
  const photosPath = path.replace(/\/attachments$/, '/photos');
  const query = useAttachmentStatus(target, id, patientId, permitted);
  const photosQuery = useQuery({
    queryKey: ['activityPhotoAttachments', user?.id, photosPath],
    queryFn: ({ signal }) => getActivityPhotoAttachments(photosPath, signal),
    enabled: photosAllowed, retry: false, staleTime: 0,
  });
  const client = useQueryClient();
  const [dialog, setDialog] = useState<'upload' | 'remove' | null>(null);
  const [drafts, setDrafts] = useState<AttachmentDraft[]>([]);
  const [removePath, setRemovePath] = useState('');
  const [progress, setProgress] = useState('');
  const [failed, setFailed] = useState<string[]>([]);
  const [consent, setConsent] = useState<'activityPhotos' | 'activityVideos' | 'recordAttachments' | null>(null);
  const [viewed, setViewed] = useState<string | null>(null);
  const [revealedPaths, setRevealedPaths] = useState<Set<string>>(() => new Set());
  function changeReveal(itemPath: string, revealed: boolean) {
    setRevealedPaths((current) => {
      const next = new Set(current);
      if (revealed) next.add(itemPath);
      else next.delete(itemPath);
      return next;
    });
  }
  const guardedUpload = useUnsavedDialog(drafts.map(({ file, caption, sensitive, sensitiveReason }) => [file.name, file.size, file.lastModified, caption, sensitive, sensitiveReason]), () => {
    setDialog(null);
    setDrafts([]);
  });
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['recordAttachment', user?.id, path] }),
      ...(activity ? [client.invalidateQueries({ queryKey: ['activityPhotoAttachments', user?.id, photosPath] })] : []),
    ]);
  };
  const upload = useMutation({
    mutationFn: (files: AttachmentDraft[]) => uploadAttachments(path, files, (done, total) => setProgress(`Enviando ${done} de ${total}…`)),
    onSuccess: async (remaining) => {
      await refresh();
      setFailed(remaining.map(({ draft, message }) => `${draft.file.name}: ${message}`));
      setDrafts(remaining.map(({ draft }) => draft));
      if (!remaining.length) setDialog(null);
    },
  });
  const remove = useMutation({ mutationFn: () => removeAttachment(removePath), onSuccess: async () => { await refresh(); setDialog(null); } });

  const attachments = allowed && permitted && !query.isError && (!patientId || !query.isFetching) ? query.data ?? [] : [];
  const photos = photosAllowed && !photosQuery.isError && (!patientId || !photosQuery.isFetching) ? photosQuery.data ?? [] : [];
  const entries = [
    ...attachments.map((attachment) => ({ attachment, itemPath: `${path}/${attachment.id}`, isPhoto: false })),
    ...photos.map((attachment) => ({ attachment, itemPath: `${photosPath}/${attachment.id}`, isPhoto: true })),
  ].sort((a, b) => (a.attachment.createdAt ?? '').localeCompare(b.attachment.createdAt ?? ''));
  const readyEntries = entries.filter(({ attachment }) => attachment.state === 'READY');
  const viewedIndex = readyEntries.findIndex(({ itemPath }) => itemPath === viewed);
  const viewedEntry = readyEntries[viewedIndex];
  const canAskPhotoConsent = activity && photosPermitted && !photosAllowed;
  const canAskGifConsent = activity && ACTIVITY_VIDEOS_ENABLED && permitted && !allowed;
  if (!entries.length && !canChange && !canAskPhotoConsent && !canAskGifConsent) return null;
  const occupied = entries.length;
  const canAdd = canChange && occupied < MAX_RECORD_ATTACHMENTS && (!allowed || (!query.isPending && !query.isError))
    && (!photosAllowed || (!photosQuery.isPending && !photosQuery.isError));
  function submit(event: FormEvent) {
    event.preventDefault();
    if (drafts.length) upload.mutate(drafts);
  }

  return (
    <section className="flex min-w-0 flex-col gap-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-medium">{photoOnly ? 'Fotos' : 'Imagens e GIFs'}</h3>
        <span className="text-sm text-muted">{occupied} {occupied === 1 ? 'anexo' : 'anexos'}</span></div>
      <div className="grid min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-2">
        {entries.map(({ attachment, itemPath, isPhoto }, index) => <div key={itemPath} className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-2">
          {attachment.state === 'READY' && <AttachmentViewer path={itemPath} attachment={attachment} activityPhoto={isPhoto}
            revealed={revealedPaths.has(itemPath)} onRevealChange={(revealed) => changeReveal(itemPath, revealed)}
            onExpand={() => setViewed(itemPath)} />}
          {!['READY', 'FAILED'].includes(attachment.state) && <p role="status" className="text-sm text-muted">Preparando o GIF…</p>}
          {attachment.state === 'FAILED' && <Alert tone="attention">Não foi possível preparar o GIF. Se ainda estiver no prazo, envie outro arquivo.</Alert>}
          {!patientId && (canRemove || attachment.state === 'FAILED') && attachment.state !== 'UPLOADING' && <Button variant="ghost" className="self-start" aria-label={`Remover anexo ${index + 1}`}
            onClick={() => { remove.reset(); setRemovePath(itemPath); setDialog('remove'); }}>Remover anexo</Button>}
        </div>)}
      </div>
      {viewedEntry && viewed && <Dialog size="wide" title={`${viewedEntry.attachment.isGif ? 'GIF' : 'Imagem'} ${viewedIndex + 1} de ${readyEntries.length}`}
        onClose={() => setViewed(null)}>
        <AttachmentViewer key={viewedEntry.itemPath} path={viewedEntry.itemPath} attachment={viewedEntry.attachment}
          activityPhoto={viewedEntry.isPhoto} fullSize revealed={revealedPaths.has(viewedEntry.itemPath)}
          onRevealChange={(revealed) => changeReveal(viewedEntry.itemPath, revealed)} />
        <DialogFooter>
          <Button variant="secondary" disabled={viewedIndex === 0} onClick={() => setViewed(readyEntries[viewedIndex - 1]!.itemPath)}>Anterior</Button>
          <Button variant="secondary" disabled={viewedIndex === readyEntries.length - 1} onClick={() => setViewed(readyEntries[viewedIndex + 1]!.itemPath)}>Próximo</Button>
          <Button onClick={() => setViewed(null)}>Fechar</Button>
        </DialogFooter>
      </Dialog>}
      {!patientId && (query.isError || photosQuery.isError) && <Alert tone="attention">Não foi possível conferir os anexos.</Alert>}
      {activity && <p className="text-sm text-muted">{photoOnly ? 'As fotos aparecem só para quem você liberar em Conta.' : 'Fotos e GIFs são compartilhados conforme as permissões de cada tipo em Conta.'}</p>}
      {canAskPhotoConsent && <Button variant="secondary" className="self-start" onClick={() => setConsent('activityPhotos')}>Liberar fotos</Button>}
      {canAskGifConsent && <Button variant="secondary" className="self-start" onClick={() => setConsent('activityVideos')}>Liberar GIFs</Button>}
      {canAdd && <Button variant="secondary" className="self-start"
        onClick={() => { upload.reset(); setDrafts([]); setFailed([]); setDialog('upload'); }}>
        {addLabel}
      </Button>}
      {dialog === 'upload' && <Dialog title={addLabel} preventClose={upload.isPending} {...guardedUpload}>
        {!activity && !allowed ? <PrivacyConsentGate area="recordAttachments" onCancel={() => setDialog(null)} /> : consent
          ? <PrivacyConsentGate area={consent} onCancel={() => setConsent(null)} onAccepted={() => setConsent(null)} />
          : <form onSubmit={submit} className="flex flex-col gap-3">
          {canAskPhotoConsent && <Button variant="secondary" onClick={() => setConsent('activityPhotos')}>Liberar fotos</Button>}
          {canAskGifConsent && <Button variant="secondary" onClick={() => setConsent('activityVideos')}>Liberar GIFs</Button>}
          <fieldset disabled={upload.isPending} className="min-w-0"><DraftPicker drafts={drafts} onChange={setDrafts} occupied={occupied} activity={activity} photosAllowed={!activity || photosAllowed} gifsAllowed={allowed} /></fieldset>
          {failed.length > 0 && <Alert tone="attention">
            <p>Os anexos recebidos foram preservados. Confira os arquivos com falha e tente novamente.</p>
            <ul className="mt-2 list-disc break-words pl-5">{failed.map((message, index) => <li key={index}>{message}</li>)}</ul>
          </Alert>}
          {upload.isError && <Alert tone="attention">{getApiError(upload.error).message}</Alert>}
          <DialogFooter>
            <Button variant="secondary" disabled={upload.isPending} onClick={guardedUpload.onClose}>Cancelar</Button>
            <Button type="submit" disabled={!drafts.length || upload.isPending || Boolean(consent)}>{upload.isPending ? progress : 'Anexar arquivos'}</Button>
          </DialogFooter>
        </form>}
      </Dialog>}
      {consent && !dialog && <Dialog title="Anexos da atividade" onClose={() => setConsent(null)}>
        <PrivacyConsentGate area={consent} audience={patientId ? 'therapist' : 'patient'} onCancel={() => setConsent(null)} onAccepted={() => setConsent(null)} />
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
    : target === 'activity' ? areas.includes('ACTIVITIES') && areas.includes('ACTIVITY_VIDEOS')
      : areas.includes('TENSION_EPISODES') && areas.includes('TENSION_ATTACHMENTS'));
  const photosPermitted = !summary.isError && target === 'activity' && areas.includes('ACTIVITIES') && areas.includes('ACTIVITY_PHOTOS');
  if (!permitted && !photosPermitted) return null;
  return <AttachmentPanel target={target} id={id} patientId={patientId} canChange={false} permitted={permitted} photosPermitted={photosPermitted} />;
}

export function RecordAttachment({ target, id, patientId, readOnly, canChange, canRemove }: {
  target: AttachmentTarget; id: string; patientId?: string; readOnly?: boolean; canChange: boolean; canRemove?: boolean;
}) {
  if (target !== 'activity' && !RECORD_ATTACHMENTS_ENABLED) return null;
  if (readOnly) return patientId ? <ProfessionalAttachment target={target} id={id} patientId={patientId} /> : null;
  return <AttachmentPanel target={target} id={id} canChange={canChange} canRemove={canRemove} photosPermitted={target === 'activity'} />;
}
