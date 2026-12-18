import { useRef, useState } from 'react';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { Dialog, DialogFooter } from '../../components/ui/dialog';
import { useAccessibility } from '../profile/use-profile';
import {
  EXTERNAL_LINK_KIND_LABEL,
  parseExternalLink,
  type ExternalLinkKind,
  type ExternalVideoInfo,
} from './external-video';

type ExternalVideoCardProps = {
  url: string | null | undefined;
  kind?: ExternalLinkKind | null;
  // Aviso de conteúdo sensível (DEC-181): o link começa escondido.
  sensitive?: boolean;
  sensitiveReason?: string | null;
};

// Cartão do link do registro. Com o aviso de conteúdo sensível (DEC-181), mostra só o motivo e o
// tipo até alguém tocar em "Ver mesmo assim". A revelação fica só nesta tela: não é gravada nem
// avisada, e ao voltar o link aparece escondido de novo. Vale igual na visão da profissional.
export function ExternalVideoCard({ url, kind, sensitive = false, sensitiveReason = null }: ExternalVideoCardProps) {
  const [revealed, setRevealed] = useState(false);
  const revealButton = useRef<HTMLButtonElement>(null);
  const hideButton = useRef<HTMLButtonElement>(null);
  const { directLanguage } = useAccessibility();

  if (!url) return null;
  const info = parseExternalLink(url);
  if (!info) return null;
  if (!sensitive) return <LinkContent info={info} kind={kind ?? null} />;

  if (!revealed) {
    return (
      <div className="flex flex-col gap-2 rounded-md border border-dashed border-field-border bg-bg p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">Conteúdo sensível</span>
          {kind && (
            <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-text">
              {EXTERNAL_LINK_KIND_LABEL[kind]}
            </span>
          )}
        </div>
        {sensitiveReason && (
          <p className="text-sm break-words">
            Motivo: <bdi dir="auto">{sensitiveReason}</bdi>
          </p>
        )}
        <p className="text-xs leading-relaxed text-muted">
          {directLanguage
            ? 'O link está escondido. Toque em "Ver mesmo assim" para mostrar.'
            : 'O link está escondido. Você escolhe se quer ver agora.'}
        </p>
        <Button
          ref={revealButton}
          type="button"
          variant="secondary"
          className="self-start"
          onClick={() => {
            setRevealed(true);
            requestAnimationFrame(() => hideButton.current?.focus());
          }}
        >
          Ver mesmo assim
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <LinkContent info={info} kind={kind ?? null} />
      <Button
        ref={hideButton}
        type="button"
        variant="ghost"
        className="self-start"
        onClick={() => {
          setRevealed(false);
          requestAnimationFrame(() => revealButton.current?.focus());
        }}
      >
        Ocultar de novo
      </Button>
    </div>
  );
}

// Vídeo de plataforma conhecida (DEC-176): nunca faz requisição à plataforma antes do toque em
// "Carregar vídeo externo". Link de qualquer site (DEC-180): nada do site carrega aqui; mostra o
// domínio inteiro e pede confirmação antes de abrir fora do Faísca.
function LinkContent({ info, kind }: { info: ExternalVideoInfo; kind: ExternalLinkKind | null }) {
  const [loaded, setLoaded] = useState(false);
  const { directLanguage } = useAccessibility();

  if (info.provider === 'site') return <SiteLinkCard info={info} kind={kind} />;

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
          {kind && kind !== 'VIDEO' && (
            <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-text">
              {EXTERNAL_LINK_KIND_LABEL[kind]}
            </span>
          )}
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

// Link de qualquer site (DEC-180): só o domínio e o caminho, sem prévia, imagem nem ícone do site.
// "Abrir em <domínio>" confirma antes de sair; o link abre em outra aba sem dizer de onde veio.
function SiteLinkCard({ info, kind }: { info: ExternalVideoInfo; kind: ExternalLinkKind | null }) {
  const [confirming, setConfirming] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const { directLanguage } = useAccessibility();
  // Ao fechar a confirmação, o foco volta ao botão que a abriu.
  const closeConfirm = () => {
    setConfirming(false);
    requestAnimationFrame(() => openButton.current?.focus());
  };
  const openLabel = `Abrir em ${info.host}`;

  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-border bg-bg p-3">
      <div className="flex min-w-0 items-center gap-2">
        <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-text">
          {kind ? EXTERNAL_LINK_KIND_LABEL[kind] : 'Link'}
        </span>
        <span className="min-w-0 truncate text-xs text-muted" title={info.displayUrl}>
          {info.displayUrl}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {directLanguage
          ? 'Nada deste site carrega no Faísca. O link abre no navegador.'
          : 'Nada deste site carrega aqui. O link abre fora do Faísca, quando você quiser.'}
      </p>
      <Button
        ref={openButton}
        variant="secondary"
        type="button"
        className="max-w-full self-start break-all"
        onClick={() => setConfirming(true)}
      >
        {openLabel}
      </Button>
      {confirming && (
        <Dialog
          title="Abrir fora do Faísca?"
          description={
            <>
              Você vai abrir <strong className="font-medium break-all text-text">{info.host}</strong> no navegador. O
              Faísca não sabe o que há nesse site.
            </>
          }
          onClose={closeConfirm}
        >
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={closeConfirm}>
              Voltar
            </Button>
            <a
              href={info.normalizedUrl}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              className={buttonClasses('primary')}
              onClick={() => setConfirming(false)}
            >
              Abrir
            </a>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  );
}
