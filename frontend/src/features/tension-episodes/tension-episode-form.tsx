import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { ScoreField } from '../../components/ui/score-field';
import { DictationHint } from '../../components/ui/dictation-hint';
import { TextAreaField, TextField } from '../../components/ui/text-field';
import { isValidDateOnly, nowTimeInAppZone, todayInAppZone } from '../activities/week';
import { useAccessibility } from '../profile/use-profile';
import { FIELD_TEXT, TEXT_MAX } from './tension-episode-labels';
import type { TensionEpisode, TensionEpisodeInput } from './tension-episodes-api';
import {
  linkDraftErrors,
  compactLinkDrafts,
  filledLinkDrafts,
  linkDraftsFrom,
  linksFromDrafts,
  recordLinksOf,
  type LinkDraft,
} from '../external-videos/external-video';
import { AttachmentDraftField } from '../record-attachments/record-attachments';
import type { AttachmentDraft } from '../record-attachments/record-attachments-api';
import { ExternalLinksField } from '../external-videos/external-links-field';
import { RecordLinksField } from '../record-links/record-links-field';
import { useRecordLinkDraft, type SyncRecordLinksResult } from '../record-links/use-record-link-draft';
import { useUnsavedChanges } from '../unsaved-changes/unsaved-changes-context';

type TextKey = 'situation' | 'behavior' | 'consequence';
const TEXT_FIELDS: TextKey[] = ['situation', 'behavior', 'consequence'];
type ScoreKey = 'tensionLevel' | 'vocalizeUrge';
type Errors = Partial<Record<string, string>>;

const EMPTY_MESSAGE: Record<TextKey, string> = {
  situation: 'Conte o que estava acontecendo.',
  behavior: 'Conte o que você fez.',
  consequence: 'Conte o que aconteceu depois.',
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

type TensionEpisodeFormProps = {
  initial?: TensionEpisode;
  sourceId?: string;
  initialSituation?: string;
  initialExternalVideoUrl?: string;
  initialDate: string;
  submitLabel: string;
  pending: boolean;
  // Erro da API: texto geral e erros por campo (VALIDATION_ERROR).
  apiError: { message: string; fields: Record<string, string> } | null;
  cancelTo: string;
  onSubmit: (
    input: TensionEpisodeInput,
    attachment: AttachmentDraft[],
    syncLinks: (recordId: string) => Promise<SyncRecordLinksResult>,
  ) => void;
};

// Formulário dos Episódios de tensão, em página própria (DEC-043). Tudo obrigatório, menos a hora
// (SPEC). A validação aqui só avisa antes; quem decide é a API.
export function TensionEpisodeForm({
  initial,
  sourceId,
  initialSituation,
  initialExternalVideoUrl,
  initialDate,
  submitLabel,
  pending,
  apiError,
  cancelTo,
  onSubmit,
}: TensionEpisodeFormProps) {
  const { oneThingAtATime } = useAccessibility();
  const [step, setStep] = useState(0);
  const [attachment, setAttachment] = useState<AttachmentDraft[]>([]);
  const [date, setDate] = useState(initial?.episodeDate ?? initialDate);
  const relatedLinks = useRecordLinkDraft({ type: 'TENSION_EPISODE', id: sourceId, date });
  const [time, setTime] = useState(initial?.episodeTime ?? '');
  const [texts, setTexts] = useState<Record<TextKey, string>>({
    situation: initial?.situation ?? initialSituation ?? '',
    behavior: initial?.behavior ?? '',
    consequence: initial?.consequence ?? '',
  });
  // Até 3 links (DEC-185); o link compartilhado de outro app entra como o primeiro.
  const [linkDrafts, setLinkDrafts] = useState<LinkDraft[]>(() =>
    linkDraftsFrom(
      initial
        ? recordLinksOf(initial)
        : initialExternalVideoUrl
          ? [{ url: initialExternalVideoUrl, kind: null, sensitive: false, sensitiveReason: null }]
          : [],
    ),
  );
  const [scores, setScores] = useState<Record<ScoreKey, number | null>>({
    tensionLevel: initial?.tensionLevel ?? null,
    vocalizeUrge: initial?.vocalizeUrge ?? null,
  });
  const [errors, setErrors] = useState<Errors>({});
  useUnsavedChanges([date, time, texts, filledLinkDrafts(linkDrafts), scores.tensionLevel, scores.vocalizeUrge, relatedLinks.changed, attachment.map(({ file, caption, sensitive, sensitiveReason }) => [file.name, file.size, file.lastModified, caption, sensitive, sensitiveReason])]);

  function validate(): Errors {
    const next: Errors = {};
    const today = todayInAppZone();
    if (!isValidDateOnly(date)) next.episodeDate = 'Escolha uma data.';
    else if (date > today) next.episodeDate = 'Esse dia ainda não chegou. Escolha hoje ou um dia anterior.';
    if (time && !TIME.test(time)) next.episodeTime = 'Escolha uma hora válida, ou deixe em branco.';
    else if (time && date === today && time > nowTimeInAppZone())
      next.episodeTime = 'Essa hora ainda não chegou. Escolha uma hora que já passou, ou deixe em branco.';
    for (const key of TEXT_FIELDS) {
      const value = texts[key].trim();
      if (!value) next[key] = EMPTY_MESSAGE[key];
      else if (value.length > TEXT_MAX) next[key] = `Este campo pode ter até ${TEXT_MAX} caracteres.`;
    }
    Object.assign(next, linkDraftErrors(linkDrafts));
    for (const key of ['tensionLevel', 'vocalizeUrge'] as const) {
      if (scores[key] === null) next[key] = 'Escolha um número de 0 a 10.';
    }
    return next;
  }

  function stepBelongsToKey(key: string): number {
    if (key === 'episodeDate' || key === 'episodeTime' || key === 'situation' || key.startsWith('external')) return 0;
    if (key === 'tensionLevel' || key === 'vocalizeUrge') return 1;
    return 2;
  }

  function handleNext() {
    const allErrors = validate();
    const stepErrors: Errors = {};
    for (const [key, value] of Object.entries(allErrors)) {
      if (value && stepBelongsToKey(key) === step) stepErrors[key] = value;
    }
    setErrors(stepErrors);
    if (Object.values(stepErrors).some(Boolean)) return;
    setStep((current) => Math.min(current + 1, 2));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (oneThingAtATime && step < 2) {
      handleNext();
      return;
    }
    const next = validate();
    setErrors(next);
    if (Object.values(next).some(Boolean)) {
      if (oneThingAtATime) {
        const firstErrorKey = Object.keys(next).find((k) => next[k]);
        if (firstErrorKey) setStep(stepBelongsToKey(firstErrorKey));
      }
      return;
    }

    const links = linksFromDrafts(linkDrafts);
    setLinkDrafts(compactLinkDrafts);
    onSubmit({
      episodeDate: date,
      episodeTime: time || null,
      situation: texts.situation.trim(),
      // A lista inteira, na ordem da tela (DEC-185). Na edição vai sempre: vazia apaga os links.
      ...((links.length > 0 || initial) && { externalLinks: links }),
      tensionLevel: scores.tensionLevel!,
      vocalizeUrge: scores.vocalizeUrge!,
      behavior: texts.behavior.trim(),
      consequence: texts.consequence.trim(),
    }, attachment, relatedLinks.sync);
  }

  const fieldError = (key: string) => errors[key] ?? apiError?.fields[key];

  const reviewFieldByKey = {
    situation: 'TENSION_SITUATION',
    behavior: 'TENSION_BEHAVIOR',
    consequence: 'TENSION_CONSEQUENCE',
  } as const;

  const textArea = (key: TextKey) => (
    <TextAreaField
      label={FIELD_TEXT[key].label}
      hint={key === 'situation' ? FIELD_TEXT.situation.hint : undefined}
      value={texts[key]}
      limit={TEXT_MAX}
      onChange={(e) => setTexts((current) => ({ ...current, [key]: e.target.value }))}
      error={fieldError(key)}
      lightReview={{
        field: reviewFieldByKey[key],
        onApply: (nextValue) => setTexts((current) => ({ ...current, [key]: nextValue })),
      }}
    />
  );

  const showStep = (index: number) => !oneThingAtATime || step === index;
  const isLastStep = !oneThingAtATime || step === 2;

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="flex flex-col gap-6">
      <fieldset disabled={pending} className="flex min-w-0 flex-col gap-6">
      {apiError && <Alert tone="attention">{apiError.message}</Alert>}
      <DictationHint />

      {oneThingAtATime && (
        <p role="status" className="text-sm font-medium text-muted">
          Passo {step + 1} de 3
        </p>
      )}

      {showStep(0) && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={FIELD_TEXT.episodeDate.label}
              type="date"
              value={date}
              max={todayInAppZone()}
              onChange={(e) => setDate(e.target.value)}
              error={fieldError('episodeDate')}
            />
            <TextField
              label={FIELD_TEXT.episodeTime.label}
              hint={FIELD_TEXT.episodeTime.hint}
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              error={fieldError('episodeTime')}
            />
          </div>
          {textArea('situation')}
          <ExternalLinksField drafts={linkDrafts} onChange={setLinkDrafts} fieldError={fieldError} />
          <AttachmentDraftField target="tension" sourceId={sourceId} draft={attachment} onChange={setAttachment} />
        </>
      )}

      {showStep(1) && (
        <>
          <ScoreField
            label={FIELD_TEXT.tensionLevel.label}
            minLabel={FIELD_TEXT.tensionLevel.min}
            maxLabel={FIELD_TEXT.tensionLevel.max}
            value={scores.tensionLevel}
            onChange={(tensionLevel) => setScores((current) => ({ ...current, tensionLevel }))}
            error={fieldError('tensionLevel')}
          />
          <ScoreField
            label={FIELD_TEXT.vocalizeUrge.label}
            hint={FIELD_TEXT.vocalizeUrge.hint}
            minLabel={FIELD_TEXT.vocalizeUrge.min}
            maxLabel={FIELD_TEXT.vocalizeUrge.max}
            value={scores.vocalizeUrge}
            onChange={(vocalizeUrge) => setScores((current) => ({ ...current, vocalizeUrge }))}
            error={fieldError('vocalizeUrge')}
          />
        </>
      )}

      {showStep(2) && (
        <>
          {textArea('behavior')}
          {textArea('consequence')}
          <RecordLinksField draft={relatedLinks} disabled={pending} />
        </>
      )}

      <div className="flex flex-wrap gap-3">
        {isLastStep ? (
          <Button key="submit" type="submit" disabled={pending}>
            {pending ? 'Salvando…' : submitLabel}
          </Button>
        ) : (
          <Button key="next" type="button" onClick={handleNext}>
            Próximo ›
          </Button>
        )}
        {oneThingAtATime && step > 0 && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setErrors({});
              setStep((current) => Math.max(current - 1, 0));
            }}
          >
            ‹ Anterior
          </Button>
        )}
        <Link to={cancelTo} className={buttonClasses('secondary')}>
          Cancelar
        </Link>
      </div>
      </fieldset>
    </form>
  );
}
