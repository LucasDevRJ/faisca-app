import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { useAccessibility } from '../profile/use-profile';
import { parseExternalVideoUrl } from './external-video';

type ExternalVideoCardProps = {
  url: string | null | undefined;
};

// Cartão de vídeo externo sob demanda (DEC-176): nunca faz requisição à plataforma externa
// antes do toque em "Carregar vídeo externo", protegendo contra gatilhos e rastreamento.
export function ExternalVideoCard({ url }: ExternalVideoCardProps) {
  const [loaded, setLoaded] = useState(false);
  const { directLanguage } = useAccessibility();

  if (!url) return null;
  const info = parseExternalVideoUrl(url);
  if (!info) return null;

  const openLabel = `Abrir no ${info.providerLabel}`;
  const privacyNotice = info.embedUrl
    ? directLanguage
      ? `O player do ${info.providerLabel} só carrega se você tocar no botão. Ele segue as regras de privacidade do ${info.providerLabel}.`
      : `O vídeo não toca sozinho. Ao carregar, o player oficial do ${info.providerLabel} será exibido conforme a privacidade da plataforma.`
    : directLanguage
      ? `Links curtos do ${info.providerLabel} abrem diretamente na plataforma.`
      : `Este link curto abre diretamente no ${info.providerLabel}, sem carregar nada aqui.`;

  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-border bg-bg p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-text">
            {info.providerLabel}
          </span>
          <span className="truncate text-xs text-muted">{info.displayUrl}</span>
        </div>
        {loaded && (
          <Button variant="ghost" type="button" className="min-h-8 px-2 py-1 text-xs" onClick={() => setLoaded(false)}>
            Ocultar player
          </Button>
        )}
      </div>

      {!loaded ? (
        <>
          <p className="text-xs leading-relaxed text-muted">{privacyNotice}</p>
          <div className="flex flex-wrap gap-2">
            {info.embedUrl && (
              <Button variant="secondary" type="button" onClick={() => setLoaded(true)}>
                Carregar vídeo externo
              </Button>
            )}
            <a
              href={info.normalizedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses(info.embedUrl ? 'ghost' : 'secondary')}
            >
              {openLabel}
            </a>
          </div>
        </>
      ) : (
        info.embedUrl && (
          <div className="flex flex-col gap-2">
            <div
              className={
                info.aspect === 'vertical'
                  ? 'mx-auto w-full max-w-[320px] overflow-hidden rounded-md border border-border bg-surface aspect-[9/16]'
                  : 'w-full overflow-hidden rounded-md border border-border bg-surface aspect-video'
              }
            >
              <iframe
                src={info.embedUrl}
                title={`Vídeo externo do ${info.providerLabel}`}
                loading="lazy"
                referrerPolicy="no-referrer"
                sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                allow="encrypted-media; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">
                {info.provider === 'instagram'
                  ? 'Alguns Reels exigem login ou não permitem reprodução incorporada.'
                  : 'Se o vídeo não carregar aqui, você pode abri-lo na plataforma.'}
              </p>
              <a
                href={info.normalizedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-primary-text underline underline-offset-4"
              >
                {openLabel}
              </a>
            </div>
          </div>
        )
      )}
    </div>
  );
}
