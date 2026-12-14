import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { choiceCardClasses } from '../../components/ui/field-styles';
import { getApiError } from '../auth/auth-api';
import { PrivacyConsentGate } from '../auth/privacy-consent';
import { AI_JOURNEY_SHOWN } from '../auth/privacy-version';
import { useSession } from '../auth/use-session';
import { firstName } from '../links/professional-labels';
import { useAiJourney, useSetAiJourneyConsent, useSetAiJourneyShare } from './use-ai-journey';

const linkClass = 'font-medium text-primary-text underline underline-offset-4';

// Configuração de "Minha jornada com IA" em Conta (DEC-173): opcional e só do paciente.
// Ligar exige o aceite do aviso atualizado; desligar apaga as leituras guardadas na hora.
export function AiJourneySettingSection() {
  const { data: user } = useSession();
  const journey = useAiJourney(AI_JOURNEY_SHOWN && Boolean(user?.profiles.patient));
  const update = useSetAiJourneyConsent();
  const updateShare = useSetAiJourneyShare();
  const [consentArea, setConsentArea] = useState<'aiJourney' | 'aiJourneyShare' | null>(null);
  const titleId = useId();
  const hintId = useId();
  const shareHintId = useId();

  if (!AI_JOURNEY_SHOWN || !user?.profiles.patient) return null;
  if (journey.data && !journey.data.enabled) return null;

  const consented = Boolean(journey.data?.consented);
  const shareableLink = journey.data?.shareableLink ?? null;
  const privacyAccepted = Boolean(user.privacyAreas.aiJourney);

  function change(nextConsent: boolean) {
    if (update.isPending) return;
    update.mutate(nextConsent, {
      onError: (error) => {
        if (getApiError(error).code === 'PRIVACY_CONSENT_REQUIRED') setConsentArea('aiJourney');
      },
    });
  }

  function changeShare(nextShared: boolean) {
    if (!shareableLink || updateShare.isPending) return;
    updateShare.mutate(
      { linkId: shareableLink.linkId, shared: nextShared },
      {
        onError: (error) => {
          if (getApiError(error).code === 'PRIVACY_CONSENT_REQUIRED') setConsentArea('aiJourneyShare');
        },
      },
    );
  }

  const error =
    (update.isError && getApiError(update.error).code !== 'PRIVACY_CONSENT_REQUIRED' && (
      <Alert tone="attention">{getApiError(update.error).message}</Alert>
    )) ||
    (updateShare.isError && getApiError(updateShare.error).code !== 'PRIVACY_CONSENT_REQUIRED' && (
      <Alert tone="attention">{getApiError(updateShare.error).message}</Alert>
    ));

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft sm:p-6"
    >
      <h2 id={titleId} className="text-xl font-semibold">
        Minha jornada com IA <span className="text-sm font-normal text-muted">(opcional)</span>
      </h2>
      <p className="text-sm text-muted">
        Quando você pedir (até uma vez a cada 30 dias), uma IA pode ler seus registros e o seu “Sobre mim” para mostrar
        padrões e mudanças ao longo dos meses. Por padrão só você vê essa leitura — e, se quiser, pode compartilhá-la
        com a sua psicóloga. Ela nunca traz diagnóstico nem fala de remédios.{' '}
        <Link to="/privacidade#minha-jornada-ia" target="_blank" rel="noopener" className={linkClass}>
          Como funciona<span className="sr-only"> (abre em nova aba)</span>
        </Link>
      </p>

      {!privacyAccepted && !consented ? (
        <>
          <p className="text-sm text-muted">Para ligar, leia e aceite o aviso de privacidade atualizado.</p>
          <div>
            <Button variant="secondary" onClick={() => setConsentArea('aiJourney')}>
              Ler e aceitar<span className="sr-only"> (Minha jornada com IA)</span>
            </Button>
          </div>
        </>
      ) : (
        <>
          <label
            className={`flex min-h-11 items-start gap-3 p-3 has-focus-visible:outline-2 has-focus-visible:outline-primary ${choiceCardClasses}`}
          >
            <input
              type="checkbox"
              className="mt-0.5"
              checked={consented}
              aria-disabled={update.isPending}
              aria-describedby={hintId}
              onChange={(event) => change(event.target.checked)}
            />
            <span className="font-medium">Ativar Minha jornada com IA</span>
          </label>
          <p id={hintId} role="status" className="text-sm text-muted">
            {consented
              ? 'Ligada. Você pode gerar uma leitura em Meus registros. Desligar apaga suas leituras na hora.'
              : 'Desligada. Nenhuma leitura da sua jornada é gerada ou enviada à IA.'}
          </p>
          {consented && shareableLink && (
            <>
              <label
                className={`flex min-h-11 items-start gap-3 p-3 has-focus-visible:outline-2 has-focus-visible:outline-primary ${choiceCardClasses}`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={shareableLink.shared}
                  aria-disabled={updateShare.isPending}
                  aria-describedby={shareHintId}
                  onChange={(event) => changeShare(event.target.checked)}
                />
                <span className="font-medium">
                  Compartilhar minhas leituras com {firstName(shareableLink.therapistName)} (psicóloga)
                </span>
              </label>
              <p id={shareHintId} role="status" className="text-sm text-muted">
                {shareableLink.shared
                  ? `${firstName(shareableLink.therapistName)} vê apenas os trechos das áreas que você já liberou para ela. Você pode desligar quando quiser.`
                  : `Somente você vê suas leituras. ${firstName(shareableLink.therapistName)} não tem acesso.`}
              </p>
            </>
          )}
        </>
      )}

      {error}

      {consentArea && (
        <Dialog title="Minha jornada com IA" onClose={() => setConsentArea(null)}>
          <PrivacyConsentGate
            area={consentArea}
            onCancel={() => setConsentArea(null)}
            onAccepted={() => setConsentArea(null)}
          />
        </Dialog>
      )}
    </section>
  );
}
