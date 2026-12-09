import { useEffect, useId, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '../../components/ui/button';
import { ANNOUNCEMENT_TEXTS, isFor } from '../announcements/announcement-texts';
import type { SessionUser } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { useAccessibility } from '../profile/use-profile';
import { selectEligibleTip, type TipDefinition } from './tip-texts';
import { useMarkTipSeen, useTipsState } from './use-tips';

// Telas onde a pessoa já está lendo ajuda, privacidade ou novidades: não compete com dica.
const SUPPRESSED_PATHS = new Set(['/novidades', '/como-funciona', '/privacidade']);

function hasVisibleAnnouncement(user: SessionUser, pathname: string): boolean {
  if (pathname === '/novidades') return false;
  const id = user.pendingAnnouncement;
  if (!id) return false;
  const text = ANNOUNCEMENT_TEXTS[id];
  return Boolean(text && isFor(text, user.profiles, user.professionalKind));
}

function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  const matchStandalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return matchStandalone || iosStandalone;
}

// Acompanha se existe algum <dialog open> (os formulários do app usam <dialog> nativo),
// garantindo a regra da #153: nunca interromper no meio de um formulário.
function useHasOpenDialog(): boolean {
  const [open, setOpen] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.querySelector('dialog[open]')) : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const check = () => setOpen(Boolean(document.querySelector('dialog[open]')));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    });
    return () => observer.disconnect();
  }, []);

  return open;
}

// Cartão discreto de Dicas (DEC-163, issue #153).
// Prioridade: aviso de privacidade > Novidades > dica. No máximo uma por dia, fora de formulários.
export function TipCard() {
  const { data: user } = useSession();
  const { pathname } = useLocation();
  const hasOpenDialog = useHasOpenDialog();

  const suppressed =
    !user ||
    Boolean(user.tipsDisabled) ||
    !user.privacyUpToDate ||
    SUPPRESSED_PATHS.has(pathname) ||
    hasVisibleAnnouncement(user, pathname) ||
    hasOpenDialog;

  const tipsQuery = useTipsState(!suppressed);
  if (suppressed || !tipsQuery.data) return null;

  const tip = selectEligibleTip(tipsQuery.data, user.profiles, {
    pathname,
    signals: tipsQuery.data.signals,
    isStandalonePwa: isStandaloneDisplayMode(),
  });
  if (!tip) return null;

  return <Card key={tip.id} tip={tip} />;
}

function Card({ tip }: { tip: TipDefinition }) {
  const titleId = useId();
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const markSeen = useMarkTipSeen();
  const navigate = useNavigate();
  const { directLanguage } = useAccessibility();

  const title = directLanguage ? tip.directTitle : tip.title;
  const body = directLanguage ? tip.directBody : tip.body;
  const steps = directLanguage ? tip.directSteps : tip.steps;
  const learnMoreLabel = tip.learnMoreLabel ?? 'Ver guia completo';

  const markSeenAndGo = (to: string) => {
    markSeen.mutate(tip.id, { onSuccess: () => navigate(to) });
  };

  return (
    <section
      role="status"
      aria-live="polite"
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg border border-border border-l-4 border-l-primary bg-surface p-4 shadow-soft"
    >
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wide text-primary-text uppercase">Dica</span>
        <h2 id={titleId} className="font-heading text-lg font-bold sm:text-xl">
          {title}
        </h2>
      </div>
      <p className="text-muted">{body}</p>
      {markSeen.isError && (
        <p role="alert" className="text-sm text-accent-text">
          Não deu para registrar agora. Tente de novo em instantes.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={markSeen.isPending} onClick={() => markSeen.mutate(tip.id)}>
          Entendi
        </Button>
        <Button
          variant="secondary"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? 'Ocultar passos' : tip.toggleLabel}
          <span aria-hidden="true">{expanded ? '▴' : '▾'}</span>
        </Button>
      </div>
      {expanded && (
        <div id={panelId} className="flex flex-col gap-3 border-t border-border pt-3">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-text">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            {tip.action ? (
              <>
                <Button
                  variant="secondary"
                  disabled={markSeen.isPending}
                  onClick={() => markSeenAndGo(tip.action!.to)}
                >
                  {tip.action.label}
                </Button>
                <button
                  type="button"
                  disabled={markSeen.isPending}
                  onClick={() => markSeenAndGo(tip.learnMoreTo)}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-primary-text underline underline-offset-4 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {learnMoreLabel}
                </button>
              </>
            ) : (
              <Button
                variant="secondary"
                disabled={markSeen.isPending}
                onClick={() => markSeenAndGo(tip.learnMoreTo)}
              >
                {learnMoreLabel}
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
