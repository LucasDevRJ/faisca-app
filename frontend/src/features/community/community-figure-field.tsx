import { useId, useRef, useState } from 'react';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { getApiError } from '../auth/auth-api';
import { CommunityFigure } from './community-figure';
import { communityShapes, communityTones, readCommunityAvatar, type CommunityAvatarKey, type CommunityShape, type CommunityTone } from './community-figures';

const shapes = Object.keys(communityShapes) as CommunityShape[];
const tones = Object.keys(communityTones) as CommunityTone[];

export function CommunityFigureField({ value, nickname, onSave, joining = false }: {
  value?: CommunityAvatarKey | null;
  nickname: string | null | undefined;
  onSave: (avatarKey: CommunityAvatarKey | null) => Promise<void> | void;
  joining?: boolean;
}) {
  const pickerId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [shape, setShape] = useState<CommunityShape | null>(null);
  const [tone, setTone] = useState<CommunityTone>('salvia');
  const current = readCommunityAvatar(value);
  const draftKey = shape ? `${shape}:${tone}` as const : null;

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function toggle() {
    if (pending) return;
    if (open) return close();
    setShape(current?.shape ?? null);
    setTone(current?.tone ?? 'salvia');
    setError(null);
    setFeedback('');
    setOpen(true);
  }

  async function save() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onSave(draftKey);
      setFeedback(joining ? 'Figura escolhida.' : 'Figura salva.');
      close();
    } catch (error) {
      setError(getApiError(error).message);
    } finally {
      setPending(false);
    }
  }

  const buttonLabel = joining && !current ? 'Escolher figura' : 'Alterar figura';
  const selectionClasses = 'min-w-0 rounded-md border px-1 py-2 text-sm text-text [overflow-wrap:anywhere]';
  const choiceClasses = (selected: boolean) => `${selectionClasses} ${selected ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-field-border bg-surface'}`;

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3" aria-label="Figura da comunidade">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <CommunityFigure avatarKey={value} />
          <div className="min-w-0">
            <p className="font-semibold">Figura da comunidade{joining ? ' (opcional)' : ''}</p>
            <p className="text-sm text-muted">{current ? `${communityShapes[current.shape].label} · ${communityTones[current.tone].label}` : 'Figura padrão'}</p>
          </div>
        </div>
        <Button ref={triggerRef} variant="secondary" aria-expanded={open} aria-controls={pickerId} aria-disabled={pending || undefined} onClick={toggle}>{buttonLabel}</Button>
      </div>
      <p role="status" className={feedback ? 'text-sm text-primary-text' : 'sr-only'}>{feedback}</p>
      <div id={pickerId} hidden={!open}>
        {open && (
          <fieldset className="flex min-w-0 flex-col gap-3 border-t border-border pt-3">
            <legend className="sr-only">Escolher figura da comunidade</legend>
            {error && <Alert tone="attention">{error}</Alert>}
            <p className="text-sm text-muted">
              Ao confirmar a escolha, você permite que o Faísca guarde a figura e a mostre junto do apelido na comunidade.{' '}
              <a href="/privacidade" target="_blank" rel="noreferrer" className="font-medium text-primary-text underline underline-offset-4">Aviso de privacidade (abre em outra aba)</a>
            </p>
            <fieldset className="min-w-0" disabled={pending}>
              <legend className="sr-only">Figura</legend>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
                <p aria-hidden="true" className="font-medium">Figura</p>
                <Button variant="ghost" onClick={() => { setShape(null); setTone('salvia'); }}>Usar padrão</Button>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {shapes.map((item) => (
                  <button key={item} type="button" aria-pressed={shape === item} className={`grid min-h-16 place-items-center content-center gap-1 ${choiceClasses(shape === item)}`} onClick={() => setShape(item)}>
                    <CommunityFigure avatarKey={`${item}:${tone}`} small />
                    {communityShapes[item].label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="min-w-0" disabled={pending}>
              <legend className="mb-2 font-medium">Cor</legend>
              <div className="flex flex-wrap gap-2">
                {tones.map((item) => (
                  <button key={item} type="button" aria-pressed={tone === item} aria-label={communityTones[item].label} title={communityTones[item].label} className={`grid size-11 place-items-center ${choiceClasses(tone === item)}`} onClick={() => setTone(item)}>
                    <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full ${communityTones[item].classes}`}>
                      {tone === item && <span className="size-2 rounded-full bg-current" />}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="flex min-w-0 items-center gap-2 rounded-md bg-bg p-2">
              <CommunityFigure avatarKey={draftKey} />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                {nickname && <p className="font-semibold">{nickname}</p>}
                <p aria-live="polite" className="text-sm text-muted">{shape ? `${communityShapes[shape].label} · ${communityTones[tone].label}` : 'Figura padrão'}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" disabled={pending} onClick={close}>Cancelar</Button>
              <Button aria-disabled={pending || undefined} onClick={() => void save()}>{pending ? 'Salvando…' : joining ? 'Usar esta figura' : 'Salvar figura'}</Button>
            </div>
          </fieldset>
        )}
      </div>
    </section>
  );
}
