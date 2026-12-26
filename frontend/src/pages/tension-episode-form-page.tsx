import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Alert } from '../components/ui/alert';
import { buttonClasses } from '../components/ui/button-styles';
import { getApiError, type ApiErrorInfo } from '../features/auth/auth-api';
import { PrivacyConsentGate } from '../features/auth/privacy-consent';
import { useSession } from '../features/auth/use-session';
import { isValidDateOnly, todayInAppZone } from '../features/activities/week';
import { TensionEpisodeForm } from '../features/tension-episodes/tension-episode-form';
import type { TensionEpisode } from '../features/tension-episodes/tension-episodes-api';
import {
  useCreateTensionEpisode,
  useTensionEpisode,
  useUpdateTensionEpisode,
} from '../features/tension-episodes/use-tension-episodes';
import { needsPrivacyConsent } from '../features/thought-records/use-thought-records';
import { useNavigateWithoutAsking } from '../features/unsaved-changes/unsaved-changes-context';
import type { TensionPageState } from './tension-page';
import { useAttachmentSave } from '../features/record-attachments/use-attachment-save';
import { playSaveFeedback } from '../features/sounds/save-sound';
import { useSaveSoundUnlock } from '../features/sounds/use-save-sound-unlock';
import { parseExternalLink } from '../features/external-videos/external-video';
import { PARTIAL_RECORD_LINKS_WARNING } from '../features/record-links/use-record-link-draft';

const backLinkClass = 'self-start font-medium text-primary-text underline underline-offset-4';

// Volta para o período do dia do episódio, com o aviso de que deu certo.
function useBackToWeek() {
  const navigate = useNavigateWithoutAsking();
  const { data: user } = useSession();
  useSaveSoundUnlock();
  return (episode: TensionEpisode, notice: string, complete = true, detail?: string) => {
    // O ciclo do dia registrado (DEC-050); sem agenda, a tela mostra a semana dele.
    const search = episode.episodeDate === todayInAppZone() ? '' : `?ciclo=${episode.episodeDate}`;
    const state: TensionPageState = { notice, ...(complete && { savedId: episode.id, savedDetail: detail }) };
    navigate(`/tensao${search}`, { state });
    if (complete && user) playSaveFeedback(user.id, 'record');
  };
}

function formError(error: unknown): { message: string; fields: Record<string, string> } | null {
  if (!error) return null;
  const { message, fields } = getApiError(error);
  return { message, fields };
}

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Link to="/tensao" className={backLinkClass}>
        ‹ Episódios de tensão
      </Link>
      <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
      {children}
    </>
  );
}

// /tensao/novo (DEC-043). ?dia=AAAA-MM-DD sugere o dia do episódio.
export function NewTensionEpisodePage() {
  const { data: user } = useSession();
  const [searchParams] = useSearchParams();
  const create = useCreateTensionEpisode();
  const backToWeek = useBackToWeek();
  const { uploading: uploadingAttachment, finish } = useAttachmentSave('tension', backToWeek);

  const today = todayInAppZone();
  const day = searchParams.get('dia');
  const initialDate = isValidDateOnly(day) && day <= today ? day : today;
  const videoParam = searchParams.get('video');
  const initialExternalVideoUrl = videoParam ? parseExternalLink(videoParam)?.normalizedUrl : undefined;
  const repeatFromId = searchParams.get('repetir') ?? '';
  const repeated = useTensionEpisode(repeatFromId, Boolean(repeatFromId));

  if (!user?.privacyAreas.tensionEpisodes || (create.isError && needsPrivacyConsent(create.error))) {
    return (
      <Frame title="Novo episódio">
        <PrivacyConsentGate area="tensionEpisodes" />
      </Frame>
    );
  }

  return (
    <Frame title="Novo episódio">
      {repeatFromId && repeated.isPending && <p aria-busy="true" className="text-muted">Carregando o episódio anterior…</p>}
      {repeatFromId && repeated.isError && <Alert tone="attention">Não foi possível carregar o episódio anterior. Volte e tente de novo.</Alert>}
      {(!repeatFromId || repeated.data) && <TensionEpisodeForm
        key={repeatFromId || initialExternalVideoUrl || 'new-tension'}
        initialSituation={repeated.data?.situation}
        initialExternalVideoUrl={initialExternalVideoUrl}
        initialDate={initialDate}
        submitLabel="Salvar episódio"
        pending={create.isPending || uploadingAttachment}
        apiError={formError(create.error)}
        cancelTo="/tensao"
        onSubmit={(input, attachment, syncLinks) =>
          create.mutate(
            { ...input, ...(repeatFromId && { repeatFromId }) },
            {
              onSuccess: async (episode) => {
                const { failed } = await syncLinks(episode.id);
                await finish(episode, attachment, failed > 0 ? PARTIAL_RECORD_LINKS_WARNING : 'Registro salvo.', failed === 0);
              },
            },
          )
        }
      />}
    </Frame>
  );
}

// /tensao/:id/editar (DEC-043). Só no dia em que o registro foi feito; depois, só leitura.
export function EditTensionEpisodePage() {
  const { id = '' } = useParams();
  const { data: user } = useSession();
  const consented = Boolean(user?.privacyAreas.tensionEpisodes);
  const episode = useTensionEpisode(id, consented);
  const update = useUpdateTensionEpisode();
  const backToWeek = useBackToWeek();
  const { uploading: uploadingAttachment, finish } = useAttachmentSave('tension', backToWeek);

  if (!consented || (episode.isError && needsPrivacyConsent(episode.error))) {
    return (
      <Frame title="Editar episódio">
        <PrivacyConsentGate area="tensionEpisodes" />
      </Frame>
    );
  }

  if (episode.isPending) {
    return (
      <Frame title="Editar episódio">
        <p className="text-muted" aria-busy="true">
          Carregando…
        </p>
      </Frame>
    );
  }

  if (episode.isError) {
    return (
      <Frame title="Editar episódio">
        <Alert tone="attention">{loadErrorMessage(getApiError(episode.error))}</Alert>
      </Frame>
    );
  }

  // Passou o dia do registro (aqui ou na API, com 409): fica como está.
  const locked = !episode.data.editable || (update.isError && getApiError(update.error).status === 409);
  if (locked) {
    return (
      <Frame title="Editar episódio">
        <Alert tone="attention">
          Este episódio só podia ser alterado no dia em que foi registrado. Ele continua guardado como está.
        </Alert>
        <Link to="/tensao" className={buttonClasses('secondary', 'self-start')}>
          Voltar para os Episódios de tensão
        </Link>
      </Frame>
    );
  }

  return (
    <Frame title="Editar episódio">
      <TensionEpisodeForm
        initial={episode.data}
        sourceId={id}
        initialDate={episode.data.episodeDate}
        submitLabel="Salvar alterações"
        pending={update.isPending || uploadingAttachment}
        apiError={formError(update.error)}
        cancelTo="/tensao"
        onSubmit={(input, attachment, syncLinks) =>
          update.mutate(
            { id, input },
            {
              onSuccess: async (saved) => {
                const { failed } = await syncLinks(saved.id);
                await finish(saved, attachment, failed > 0 ? PARTIAL_RECORD_LINKS_WARNING : 'Alterações salvas.', failed === 0);
              },
            },
          )
        }
      />
    </Frame>
  );
}

function loadErrorMessage(error: ApiErrorInfo): string {
  if (error.status === 404 || error.status === 400) return 'Não encontramos este episódio.';
  if (error.status === 403) return 'Você não tem acesso a este episódio.';
  return error.message;
}
