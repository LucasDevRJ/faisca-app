import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { choiceCardClasses } from '../../components/ui/field-styles';
import { getApiError } from '../auth/auth-api';
import { PrivacyConsentGate } from '../auth/privacy-consent';
import { AI_SYNTHESIS_SHOWN } from '../auth/privacy-version';
import { useSession } from '../auth/use-session';
import type { PatientLink } from '../links/links-api';
import { firstName } from '../links/professional-labels';
import { useSetAiSynthesisConsent } from '../links/use-links';

const linkClass = 'font-medium text-primary-text underline underline-offset-4';

// "Síntese com IA" em Conta, no cartão da psicóloga (DEC-152, DEC-158). Opcional e por vínculo: o
// paciente liga depois de aceitar o aviso que cita a síntese, e desligar apaga as sínteses na hora.
// Só aparece com a funcionalidade ligada nos dois lados: a API manda o campo, e o app mostra o texto
// da síntese no aviso. Sem o texto no aviso, o aceite não liberaria a síntese.
export function AiSynthesisSetting({ link }: { link: PatientLink }) {
  if (!AI_SYNTHESIS_SHOWN || link.kind !== 'PSICOLOGIA' || link.aiSynthesis === undefined) return null;
  return <AiSynthesisSettingBody link={link} state={link.aiSynthesis} />;
}

function AiSynthesisSettingBody({ link, state }: { link: PatientLink; state: 'ON' | 'OFF' }) {
  const { data: user } = useSession();
  const update = useSetAiSynthesisConsent();
  const [consentOpen, setConsentOpen] = useState(false);
  const titleId = useId();
  const hintId = useId();
  const patientHintId = useId();
  const name = firstName(link.therapist.name);
  const consented = Boolean(user?.privacyAreas.aiSynthesis);
  const patientVisible = Boolean(link.aiSynthesisPatientVisible);

  const explanation = (
    <p className="text-sm text-muted">
      Antes das consultas, uma IA pode resumir para {name} os registros das áreas que você já liberou para ela. Ela
      não passa a ver nada além do que já vê, e a síntese nunca traz diagnóstico nem fala de remédios.{' '}
      <Link to="/privacidade#sintese-ia" target="_blank" rel="noopener" className={linkClass}>
        Como funciona<span className="sr-only"> (abre em nova aba)</span>
      </Link>
    </p>
  );

  function change(consent: boolean, nextPatientVisible?: boolean) {
    // Sem `disabled` durante o envio, para o foco não sair da caixa; o clique repetido é ignorado.
    if (update.isPending) return;
    update.mutate(
      { linkId: link.id, consent, patientVisible: nextPatientVisible },
      {
        // Aceite que ficou para trás (por exemplo, em outro aparelho): pede de novo, em vez do erro.
        onError: (error) => {
          if (getApiError(error).code === 'PRIVACY_CONSENT_REQUIRED') setConsentOpen(true);
        },
      },
    );
  }

  const consentDialog = consentOpen && (
    <Dialog title="Síntese com IA" onClose={() => setConsentOpen(false)}>
      <PrivacyConsentGate
        area="aiSynthesis"
        onCancel={() => setConsentOpen(false)}
        onAccepted={() => setConsentOpen(false)}
      />
    </Dialog>
  );

  const error = update.isError && getApiError(update.error).code !== 'PRIVACY_CONSENT_REQUIRED' && (
    <Alert tone="attention">{getApiError(update.error).message}</Alert>
  );

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h3 id={titleId} className="font-semibold">
        Síntese com IA <span className="text-sm font-normal text-muted">(opcional)</span>
      </h3>
      {explanation}
      {!consented && state === 'OFF' ? (
        <>
          <p className="text-sm text-muted">Para ligar, leia e aceite o aviso de privacidade atualizado.</p>
          <div>
            <Button variant="secondary" onClick={() => setConsentOpen(true)}>
              Ler e aceitar<span className="sr-only"> (síntese com IA para {name})</span>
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
              checked={state === 'ON'}
              aria-disabled={update.isPending}
              aria-describedby={hintId}
              onChange={(event) => change(event.target.checked)}
            />
            <span className="font-medium">Permitir a síntese com IA para {name}</span>
          </label>
          {/* Fora do label, para não entrar no nome da caixa; região viva para quem usa leitor de tela. */}
          <p id={hintId} role="status" className="text-sm text-muted">
            {state === 'ON'
              ? `Ligada. Desligar apaga na hora as sínteses que ${name} recebeu.`
              : `Desligada. ${name} não recebe nenhuma síntese.`}
          </p>
          {state === 'ON' && (
            <>
              <label
                className={`flex min-h-11 items-start gap-3 p-3 has-focus-visible:outline-2 has-focus-visible:outline-primary ${choiceCardClasses}`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={patientVisible}
                  aria-disabled={update.isPending}
                  aria-describedby={patientHintId}
                  onChange={(event) => change(true, event.target.checked)}
                />
                <span className="font-medium">Também quero ver uma versão curta da síntese</span>
              </label>
              <p id={patientHintId} className="text-sm text-muted">
                Mostra em Meus registros o que mais aparece, o que mudou e o que parece ajudar. Você pode desligar
                quando quiser.
              </p>
            </>
          )}
        </>
      )}
      {error}
      {consentDialog}
    </section>
  );
}
