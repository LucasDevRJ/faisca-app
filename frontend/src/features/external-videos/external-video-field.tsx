import { Button } from '../../components/ui/button';
import { choiceCardClasses } from '../../components/ui/field-styles';
import { TextField } from '../../components/ui/text-field';
import { useAccessibility } from '../profile/use-profile';
import {
  EXTERNAL_LINK_KIND_LABEL,
  EXTERNAL_LINK_KINDS,
  INVALID_EXTERNAL_LINK_MESSAGE,
  parseExternalLink,
  normalizeSensitiveReason,
  SENSITIVE_REASON_MAX,
  SENSITIVE_REASON_SUGGESTIONS,
  type ExternalLinkKind,
} from './external-video';

type ExternalVideoFieldProps = {
  value: string;
  onChange: (value: string) => void;
  kind: ExternalLinkKind | null;
  onKindChange: (kind: ExternalLinkKind | null) => void;
  // Aviso de conteúdo sensível e motivo (DEC-181).
  sensitive: boolean;
  onSensitiveChange: (sensitive: boolean) => void;
  reason: string;
  onReasonChange: (reason: string) => void;
  reasonError?: string;
  error?: string;
  // Na lista de links (DEC-185): rótulo de cada bloco, sem a dica repetida, e sem o "Limpar" quando
  // o bloco tem o próprio "Remover este link".
  label?: string;
  showHint?: boolean;
  clearable?: boolean;
  name?: string;
};

const chipClasses = (selected: boolean) =>
  `min-h-11 rounded-full border px-4 text-sm transition-colors motion-reduce:transition-none ${
    selected
      ? 'border-primary bg-primary font-medium text-on-primary'
      : 'border-field-border bg-surface text-text hover:border-primary'
  }`;

// Campo opcional para colar o link do que aconteceu (DEC-176): vídeo de plataforma conhecida ou,
// desde a DEC-180, qualquer site. Com o link reconhecido, a pessoa pode dizer o tipo e pôr um aviso
// de conteúdo sensível com o motivo (DEC-181), tudo opcional.
export function ExternalVideoField({
  value,
  onChange,
  kind,
  onKindChange,
  sensitive,
  onSensitiveChange,
  reason,
  onReasonChange,
  reasonError,
  error,
  label = 'Link do que aconteceu (opcional)',
  showHint = true,
  clearable = true,
  name = 'externalVideoUrl',
}: ExternalVideoFieldProps) {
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
            name={name}
            type="url"
            label={label}
            hint={showHint ? hint : undefined}
            placeholder="https://..."
            value={value}
            onChange={(event) => onChange(event.target.value)}
            error={liveError}
          />
        </div>
        {trimmed && clearable && (
          <Button
            type="button"
            variant="ghost"
            className="mb-0.5 shrink-0"
            onClick={() => {
              onChange('');
              onKindChange(null);
              onSensitiveChange(false);
              onReasonChange('');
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
                  className={chipClasses(selected)}
                >
                  {EXTERNAL_LINK_KIND_LABEL[option]}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      {parsed && !error && (
        <div className={`flex flex-col gap-3 p-3 ${sensitive ? 'rounded-md border border-primary bg-primary/10' : choiceCardClasses}`}>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 shrink-0 accent-primary"
              checked={sensitive}
              onChange={(event) => {
                onSensitiveChange(event.target.checked);
                if (!event.target.checked) onReasonChange('');
              }}
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">Pôr aviso de conteúdo sensível</span>
              <span className="text-sm text-muted">
                {directLanguage
                  ? 'O link fica escondido até alguém tocar em "Ver mesmo assim". Vale para você e para a profissional.'
                  : 'O link fica escondido até alguém tocar em "Ver mesmo assim", para você e para a profissional. Bom para rever o registro sem surpresa.'}
              </span>
            </span>
          </label>
          {sensitive && (
            <div className="flex flex-col gap-2">
              <TextField
                name={`${name}-sensitiveReason`}
                label="Motivo do aviso (opcional)"
                hint={`Até ${SENSITIVE_REASON_MAX} caracteres. ${normalizeSensitiveReason(reason).length} de ${SENSITIVE_REASON_MAX}.`}
                value={reason}
                onChange={(event) => onReasonChange(event.target.value)}
                error={reasonError}
              />
              <fieldset className="flex flex-col gap-1.5">
                <legend className="mb-1.5 text-sm text-muted">Sugestões (toque para usar)</legend>
                <div className="flex flex-wrap gap-2">
                  {SENSITIVE_REASON_SUGGESTIONS.map((suggestion) => {
                    const selected = reason.trim() === suggestion;
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onReasonChange(selected ? '' : suggestion)}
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
      )}
    </div>
  );
}
