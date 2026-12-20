import { useId, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Button } from '../../components/ui/button';
import { FieldError } from '../../components/ui/field-error';
import { useAccessibility } from '../profile/use-profile';
import { EXTERNAL_LINKS_MAX, newLinkDraft, parseExternalLink, type LinkDraft } from './external-video';
import { ExternalVideoField } from './external-video-field';

type ExternalLinksFieldProps = {
  drafts: LinkDraft[];
  // Recebe o setState do formulário: cada mudança parte da lista mais recente, porque o "Limpar" e o
  // aviso mudam mais de um campo de uma vez.
  onChange: Dispatch<SetStateAction<LinkDraft[]>>;
  // Erros do formulário e da API, nas mesmas chaves (externalLinks, externalLinks.1.url…).
  fieldError: (key: string) => string | undefined;
};

// Até 3 links no registro (DEC-185). Cada bloco tem o próprio tipo e o próprio aviso de conteúdo
// sensível. A ordem muda com os botões ↑ e ↓ (sem arrastar, mais fácil no celular e no teclado), e
// o primeiro link é o que o app antigo ainda mostra.
export function ExternalLinksField({ drafts, onChange, fieldError }: ExternalLinksFieldProps) {
  const { directLanguage } = useAccessibility();
  const [announcement, setAnnouncement] = useState('');
  const container = useRef<HTMLDivElement>(null);
  const listErrorId = useId();
  const listError = fieldError('externalLinks');
  const many = drafts.length > 1;
  const allRecognized = drafts.every((draft) => draft.url.trim() && parseExternalLink(draft.url.trim()));
  const canAdd = drafts.length < EXTERNAL_LINKS_MAX && allRecognized;

  const update = (id: string, patch: Partial<LinkDraft>) =>
    onChange((current) => current.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)));

  // Foco no lugar certo depois de cada mudança: o bloco novo, o vizinho ou o botão que ficou.
  const focusLater = (selector: string) =>
    requestAnimationFrame(() => container.current?.querySelector<HTMLElement>(selector)?.focus());

  function add() {
    const draft = newLinkDraft();
    onChange([...drafts, draft]);
    setAnnouncement(`Link ${drafts.length + 1} adicionado.`);
    focusLater(`[data-link-id="${draft.id}"] input[type="url"]`);
  }

  // "Remover" só aparece com mais de um link, então sempre sobra um vizinho para receber o foco.
  function remove(index: number) {
    const next = drafts.filter((_, i) => i !== index);
    onChange(next);
    setAnnouncement(`Link ${index + 1} removido.`);
    const neighbor = next[Math.min(index, next.length - 1)];
    if (neighbor) focusLater(`[data-link-id="${neighbor.id}"] input[type="url"]`);
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    const next = [...drafts];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    onChange(next);
    setAnnouncement(`O link ${index + 1} agora é o link ${target + 1}.`);
    // O botão usado some na ponta da lista: o foco passa para o outro sentido.
    const atEdge = target === 0 || target === next.length - 1;
    const keep = direction === -1 ? (atEdge ? 'down' : 'up') : atEdge ? 'up' : 'down';
    focusLater(`[data-link-id="${moved.id}"] [data-move="${keep}"]`);
  }

  return (
    <div
      ref={container}
      className="flex flex-col gap-3"
      // Com vários links, o grupo tem nome e aponta para o erro da lista inteira.
      role={many ? 'group' : undefined}
      aria-label={many ? 'Links do que aconteceu' : undefined}
      aria-describedby={many && listError ? listErrorId : undefined}
    >
      {many && (
        <p className="text-sm text-muted">
          {directLanguage
            ? `Até ${EXTERNAL_LINKS_MAX} links. O primeiro aparece primeiro.`
            : `Até ${EXTERNAL_LINKS_MAX} links. Use ↑ e ↓ para escolher qual aparece primeiro.`}
        </p>
      )}
      {drafts.map((draft, index) => {
        const position = index + 1;
        const block = (
          <ExternalVideoField
            name={`externalLinks-${index}`}
            label={many ? `Link ${position} (opcional)` : undefined}
            showHint={index === 0}
            clearable={!many}
            value={draft.url}
            onChange={(url) => update(draft.id, { url })}
            kind={draft.kind}
            onKindChange={(kind) => update(draft.id, { kind })}
            sensitive={draft.sensitive}
            onSensitiveChange={(sensitive) => update(draft.id, { sensitive })}
            reason={draft.reason}
            onReasonChange={(reason) => update(draft.id, { reason })}
            reasonError={fieldError(`externalLinks.${index}.sensitiveReason`)}
            error={fieldError(`externalLinks.${index}.url`) ?? (index === 0 ? fieldError('externalVideoUrl') : undefined)}
          />
        );
        if (!many) return <div key={draft.id} data-link-id={draft.id}>{block}</div>;
        return (
          <div
            key={draft.id}
            data-link-id={draft.id}
            className="flex flex-col gap-2 rounded-md border border-border bg-bg p-3"
          >
            {block}
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {index > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  data-move="up"
                  aria-label={`Subir o link ${position}`}
                  onClick={() => move(index, -1)}
                >
                  <span aria-hidden="true">↑</span> Subir
                </Button>
              )}
              {index < drafts.length - 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  data-move="down"
                  aria-label={`Descer o link ${position}`}
                  onClick={() => move(index, 1)}
                >
                  <span aria-hidden="true">↓</span> Descer
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                className="col-span-2 sm:ml-auto"
                // O nome começa pelo texto visível, para o comando de voz "Remover este link" funcionar.
                aria-label={`Remover este link (link ${position})`}
                onClick={() => remove(index)}
              >
                Remover este link
              </Button>
            </div>
          </div>
        );
      })}
      {listError && (
        <div role="alert">
          <FieldError id={listErrorId}>{listError}</FieldError>
        </div>
      )}
      {canAdd && (
        <Button type="button" variant="secondary" className="self-start" onClick={add}>
          <span aria-hidden="true">+</span> Adicionar outro link
        </Button>
      )}
      {/* Sempre montado: anuncia o que mudou na lista para quem usa leitor de tela. */}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
