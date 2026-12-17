import { Button } from '../../components/ui/button';
import { TextField } from '../../components/ui/text-field';
import { useAccessibility } from '../profile/use-profile';
import {
  EXTERNAL_LINK_KIND_LABEL,
  EXTERNAL_LINK_KINDS,
  INVALID_EXTERNAL_LINK_MESSAGE,
  parseExternalLink,
  type ExternalLinkKind,
} from './external-video';

type ExternalVideoFieldProps = {
  value: string;
  onChange: (value: string) => void;
  kind: ExternalLinkKind | null;
  onKindChange: (kind: ExternalLinkKind | null) => void;
  error?: string;
};

// Campo opcional para colar o link do que aconteceu (DEC-176): vídeo de plataforma conhecida ou,
// desde a DEC-180, qualquer site. Com o link reconhecido, a pessoa pode dizer o tipo (opcional).
export function ExternalVideoField({ value, onChange, kind, onKindChange, error }: ExternalVideoFieldProps) {
  const { directLanguage } = useAccessibility();
  const trimmed = value.trim();
  const parsed = trimmed ? parseExternalLink(trimmed) : null;
  const liveError = error ?? (trimmed && !parsed ? INVALID_EXTERNAL_LINK_MESSAGE : undefined);

  const hint = directLanguage
    ? 'Opcional. Aceita vídeo, post, notícia, música ou outro site. Nada carrega sozinho.'
    : 'Opcional: se algo que você viu ou ouviu fez parte da situação (vídeo, post, notícia, música…), cole o link. Nada carrega sozinho.';

  const recognized = parsed
    ? parsed.provider === 'site'
      ? `${parsed.host}. Fica salvo com o botão para abrir no site.`
      : `${parsed.providerLabel}${parsed.embedUrl ? '. O vídeo só aparece se você tocar.' : '. Fica salvo com o botão para abrir na plataforma.'}`
    : null;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            name="externalVideoUrl"
            type="url"
            label="Link do que aconteceu (opcional)"
            hint={hint}
            placeholder="https://..."
            value={value}
            onChange={(event) => onChange(event.target.value)}
            error={liveError}
          />
        </div>
        {trimmed && (
          <Button
            type="button"
            variant="ghost"
            className="mb-0.5 shrink-0"
            onClick={() => {
              onChange('');
              onKindChange(null);
            }}
            aria-label="Limpar link"
          >
            Limpar
          </Button>
        )}
      </div>
      {/* Sempre montado, para o leitor de tela anunciar quando o link é reconhecido. */}
      <div role="status">
        {recognized && !error && (
          <p className="text-sm break-words text-primary-text">
            Link reconhecido: <strong>{recognized}</strong>
          </p>
        )}
      </div>
      {parsed && !error && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Que tipo de link é? (opcional)</legend>
          <div className="flex flex-wrap gap-2">
            {EXTERNAL_LINK_KINDS.map((option) => {
              const selected = kind === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onKindChange(selected ? null : option)}
                  className={`min-h-11 rounded-full border px-4 text-sm transition-colors motion-reduce:transition-none ${
                    selected
                      ? 'border-primary bg-primary font-medium text-on-primary'
                      : 'border-field-border bg-surface text-text hover:border-primary'
                  }`}
                >
                  {EXTERNAL_LINK_KIND_LABEL[option]}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}
