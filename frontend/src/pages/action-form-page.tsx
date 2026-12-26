import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { buttonClasses } from '../components/ui/button-styles';
import { ActionForm } from '../features/actions/action-form';
import { CATEGORIES } from '../features/actions/action-labels';
import type { Action, ActionCategory } from '../features/actions/actions-api';
import { useAction, useActionCorrectionOpen, useCorrectAction, useCreateAction, useUpdateAction } from '../features/actions/use-actions';
import { isValidDateOnly, todayInAppZone } from '../features/activities/week';
import { getApiError } from '../features/auth/auth-api';
import { PrivacyConsentGate } from '../features/auth/privacy-consent';
import { useSession } from '../features/auth/use-session';
import { needsPrivacyConsent } from '../features/thought-records/use-thought-records';
import { useNavigateWithoutAsking } from '../features/unsaved-changes/unsaved-changes-context';
import { PARTIAL_RECORD_LINKS_WARNING } from '../features/record-links/use-record-link-draft';
import type { ActionsPageState } from './actions-page';
import { playSaveFeedback } from '../features/sounds/save-sound';
import { useSaveSoundUnlock } from '../features/sounds/use-save-sound-unlock';

const backLinkClass = 'self-start font-medium text-primary-text underline underline-offset-4';

// Volta para o ciclo do dia da ação, com o aviso de que deu certo (DEC-050).
function useBackToPeriod() {
  const navigate = useNavigateWithoutAsking();
  const { data: user } = useSession();
  useSaveSoundUnlock();
  return (action: Action, notice: string, confirm = false) => {
    const search = action.actionDate === todayInAppZone() ? '' : `?ciclo=${action.actionDate}`;
    const state: ActionsPageState = { notice, ...(confirm && { savedId: action.id }) };
    navigate(`/acao${search}`, { state });
    if (confirm && user) playSaveFeedback(user.id, 'record');
  };
}

function formError(error: unknown) {
  if (!error) return null;
  const { message, fields } = getApiError(error);
  return { message, fields };
}

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Link to="/acao" className={backLinkClass}>
        ‹ Ação
      </Link>
      <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
      {children}
    </>
  );
}

// /acao/nova (DEC-052). ?dia=AAAA-MM-DD sugere o dia; ?nome= e ?tipo= vêm do "Repetir do ciclo passado".
export function NewActionPage() {
  const { data: user } = useSession();
  const [searchParams] = useSearchParams();
  const create = useCreateAction();
  const back = useBackToPeriod();

  const today = todayInAppZone();
  const day = searchParams.get('dia');
  const type = searchParams.get('tipo');
  const initial = {
    actionDate: isValidDateOnly(day) && day >= today ? day : today,
    name: searchParams.get('nome')?.slice(0, 100) ?? '',
    category: CATEGORIES.includes(type as ActionCategory) ? (type as ActionCategory) : undefined,
  };

  if (!user?.privacyAreas.actions || (create.isError && needsPrivacyConsent(create.error))) {
    return (
      <Frame title="Nova ação">
        <PrivacyConsentGate area="actions" />
      </Frame>
    );
  }

  return (
    <Frame title="Nova ação">
      <ActionForm
        today={today}
        initial={initial}
        submitLabel="Salvar ação"
        pending={create.isPending}
        apiError={formError(create.error)}
        cancelTo="/acao"
        onSubmit={(input, syncLinks) =>
          create.mutate(input, {
            onSuccess: async (action) => {
              const { failed } = await syncLinks(action.id);
              back(action, failed > 0 ? PARTIAL_RECORD_LINKS_WARNING : 'Ação salva.', failed === 0 && action.status === 'AVALIADA');
            },
          })
        }
      />
    </Frame>
  );
}

// /acao/:id/editar (DEC-052). Planejada ou avaliada no prazo de correção (DEC-129).
export function EditActionPage() {
  const { id = '' } = useParams();
  const { data: user } = useSession();
  const consented = Boolean(user?.privacyAreas.actions);
  const action = useAction(id, consented);
  const update = useUpdateAction();
  const correct = useCorrectAction();
  const correctionOpen = useActionCorrectionOpen(action.data?.evaluationEditableUntil);
  const back = useBackToPeriod();

  if (!consented || (action.isError && needsPrivacyConsent(action.error))) {
    return (
      <Frame title="Editar ação">
        <PrivacyConsentGate area="actions" />
      </Frame>
    );
  }

  if (action.isPending) {
    return (
      <Frame title="Editar ação">
        <p className="text-muted" aria-busy="true">
          Carregando…
        </p>
      </Frame>
    );
  }

  if (action.isError) {
    const { status } = getApiError(action.error);
    return (
      <Frame title="Editar ação">
        <Alert tone="attention">
          {status === 404 || status === 403 ? 'Não encontramos esta ação.' : 'Não conseguimos carregar a ação. Tente de novo.'}
        </Alert>
      </Frame>
    );
  }

  const evaluated = action.data.status === 'AVALIADA';
  const final = (action.data.status !== 'PLANEJADA' && !(evaluated && correctionOpen))
    || (update.isError && getApiError(update.error).status === 409)
    || (correct.isError && getApiError(correct.error).code === 'ACTION_CORRECTION_CLOSED');
  if (final) {
    return (
      <Frame title="Editar ação">
        <Alert tone="attention">
          {evaluated ? 'O prazo para corrigir esta ação terminou. Ela continua guardada como está.'
            : 'Esta ação já foi avaliada ou marcada como não realizada. Ela continua guardada como está.'}
        </Alert>
        <Link to="/acao" className={buttonClasses('secondary', 'self-start')}>
          Voltar para a Ação
        </Link>
      </Frame>
    );
  }

  return (
    <Frame title={evaluated ? 'Corrigir ação' : 'Editar ação'}>
      {evaluated && <p className="text-muted">Você pode corrigir esta ação até o fim do dia da avaliação, no horário de São Paulo.</p>}
      <ActionForm
        key={`${id}:${action.data.status}`}
        today={todayInAppZone()}
        initial={action.data}
        sourceId={id}
        editing
        submitLabel="Salvar alterações"
        pending={update.isPending || correct.isPending}
        apiError={formError(evaluated ? correct.error : update.error)}
        cancelTo="/acao"
        onSubmit={(input, syncLinks) => {
          const { actionDate, name, category, expectation } = input;
          const fields = { actionDate, name, category, expectation };
          const onSuccess = async (saved: Action) => {
            const { failed } = await syncLinks(saved.id);
            back(saved, failed > 0 ? PARTIAL_RECORD_LINKS_WARNING : 'Alterações salvas.');
          };
          if (input.status === 'AVALIADA') {
            const { pleasure, achievement, observation } = input;
            correct.mutate({ id, input: { ...fields, pleasure, achievement, observation } }, { onSuccess });
            return;
          }
          update.mutate({ id, input: fields }, { onSuccess });
        }}
      />
    </Frame>
  );
}
