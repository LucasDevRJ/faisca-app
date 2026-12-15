import { Button } from '../../components/ui/button';
import { TextField } from '../../components/ui/text-field';
import { useAccessibility } from '../profile/use-profile';
import { INVALID_EXTERNAL_VIDEO_MESSAGE, parseExternalVideoUrl } from './external-video';

type ExternalVideoFieldProps = {
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

// Campo opcional para colar o link de um vídeo externo (DEC-176).
export function ExternalVideoField({ value, onChange, error }: ExternalVideoFieldProps) {
  const { directLanguage } = useAccessibility();
  const trimmed = value.trim();
  const parsed = trimmed ? parseExternalVideoUrl(trimmed) : null;
  const liveError = error ?? (trimmed && !parsed ? INVALID_EXTERNAL_VIDEO_MESSAGE : undefined);

  const hint = directLanguage
    ? 'Opcional. Aceita links de Instagram Reels, TikTok, YouTube ou Vimeo. O vídeo só carrega se você tocar.'
    : 'Opcional — se algum vídeo despertou essa situação, cole o link (Instagram Reels, TikTok, YouTube ou Vimeo). Ele não toca sozinho.';

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            name="externalVideoUrl"
            type="url"
            label="Link de vídeo externo (opcional)"
            hint={hint}
            placeholder="https://www.instagram.com/reel/..."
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
            onClick={() => onChange('')}
            aria-label="Limpar link de vídeo externo"
          >
            Limpar
          </Button>
        )}
      </div>
      {parsed && !error && (
        <p className="text-sm text-primary-text">
          Link reconhecido: <strong>{parsed.providerLabel}</strong>
          {parsed.embedUrl
            ? ' — será exibido sob demanda com opção de abrir na plataforma.'
            : ' — será salvo com botão para abrir na plataforma.'}
        </p>
      )}
    </div>
  );
}
