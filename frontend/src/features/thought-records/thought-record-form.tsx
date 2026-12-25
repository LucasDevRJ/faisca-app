import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { ScoreField } from '../../components/ui/score-field';
import { DictationHint } from '../../components/ui/dictation-hint';
import { TextAreaField, TextField } from '../../components/ui/text-field';
import { isValidDateOnly, todayInAppZone } from '../activities/week';
import { useAccessibility } from '../profile/use-profile';
import { AlternativeFields } from './alternative-fields';
import { emotionsAfter, initialAlternativeState, validateAlternative } from './alternative-state';
import {
  EMOTION_LABEL,
  emotionName,
  EMOTIONS,
  FIELD_TEXT,
  INTENSITY_TEXT,
  OTHER_LABEL_MAX,
  TEXT_MAX,
} from './thought-record-labels';
import type { Emotion, ThoughtRecord, ThoughtRecordInput } from './thought-records-api';
import { choiceCardClasses } from '../../components/ui/field-styles';
import { FieldError } from '../../components/ui/field-error';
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
import { useRecordMentionDraft } from '../record-links/use-record-mentions';
import { useUnsavedChanges } from '../unsaved-changes/unsaved-changes-context';

type TextKey = 'situation' | 'automaticThought' | 'behavior' | 'consequence';
const TEXT_FIELDS: TextKey[] = ['situation', 'automaticThought', 'behavior', 'consequence'];

type EmotionState = { intensity: number | null; otherLabel: string };
type Errors = Partial<Record<string, string>>;

const EMPTY_MESSAGE: Record<TextKey, string> = {
  situation: 'Conte qual foi a situação.',
  automaticThought: 'Conte qual pensamento veio.',
  behavior: 'Conte o que você fez.',
  consequence: 'Conte qual foi a consequência.',
};

type ThoughtRecordFormProps = {
  initial?: ThoughtRecord;
  sourceId?: string;
  initialExternalVideoUrl?: string;
  initialDate: string;
  submitLabel: string;
  pending: boolean;
  // Erro da API: texto geral e erros por campo (VALIDATION_ERROR).
  apiError: { message: string; fields: Record<string, string> } | null;
  cancelTo: string;
  onSubmit: (input: ThoughtRecordInput, attachment: AttachmentDraft | null) => void;
};

// Formulário do Registro de Pensamentos, em página própria (DEC-040). Todos os campos são
// obrigatórios (SPEC), menos a explicação alternativa e o "como me sinto agora" (DEC-055). A
// validação aqui só avisa antes; quem decide é a API.
export function ThoughtRecordForm({
  initial,
  sourceId,
  initialExternalVideoUrl,
  initialDate,
  submitLabel,
  pending,
  apiError,
  cancelTo,
  onSubmit,
}: ThoughtRecordFormProps) {
  const { oneThingAtATime, directLanguage } = useAccessibility();
  const [step, setStep] = useState(0);
  const [attachment, setAttachment] = useState<AttachmentDraft | null>(null);
  const [date, setDate] = useState(initial?.situationDate ?? initialDate);
  const [texts, setTexts] = useState<Record<TextKey, string>>({
    situation: initial?.situation ?? '',
    automaticThought: initial?.automaticThought ?? '',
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
  const [belief, setBelief] = useState<number | null>(initial?.beliefLevel ?? null);
  const [emotions, setEmotions] = useState<Partial<Record<Emotion, EmotionState>>>(() =>
    Object.fromEntries(
      (initial?.emotions ?? []).map((e) => [e.emotion, { intensity: e.intensity, otherLabel: e.otherLabel ?? '' }]),
    ),
  );
  const [alternative, setAlternative] = useState(() => initialAlternativeState(initial));
  const mentions = useRecordMentionDraft({ type: 'THOUGHT_RECORD', id: sourceId, date, version: initial?.updatedAt });
  const [errors, setErrors] = useState<Errors>({});

  const selected = EMOTIONS.filter((emotion) => emotions[emotion]);
  useUnsavedChanges([
    date,
    texts,
    filledLinkDrafts(linkDrafts),
    belief,
    // Na ordem fixa das emoções: marcar e desmarcar volta a "nada mudou".
    selected.map((emotion) => [emotion, emotions[emotion]!.intensity, emotions[emotion]!.otherLabel, alternative.after[emotion]]),
    alternative.text,
    alternative.feelNow,
    mentions.changed,
    attachment && [attachment.file.name, attachment.file.size, attachment.file.lastModified, attachment.caption],
  ]);

  function toggleEmotion(emotion: Emotion, on: boolean) {
    setEmotions((current) => {
      const next = { ...current };
      if (on) next[emotion] = { intensity: null, otherLabel: '' };
      else delete next[emotion];
      return next;
    });
  }

  function updateEmotion(emotion: Emotion, change: Partial<EmotionState>) {
    setEmotions((current) => ({ ...current, [emotion]: { ...current[emotion]!, ...change } }));
  }

  function validate(): Errors {
    const next: Errors = {};
    if (!isValidDateOnly(date)) next.situationDate = 'Escolha uma data.';
    else if (date > todayInAppZone()) next.situationDate = 'Esse dia ainda não chegou. Escolha hoje ou um dia anterior.';
    for (const key of TEXT_FIELDS) {
      const value = texts[key].trim();
      if (!value) next[key] = EMPTY_MESSAGE[key];
      else if (value.length > TEXT_MAX) next[key] = `Este campo pode ter até ${TEXT_MAX} caracteres.`;
    }
    Object.assign(next, linkDraftErrors(linkDrafts));
    if (belief === null) next.beliefLevel = 'Escolha um número de 0 a 10.';
    if (selected.length === 0) next.emotions = 'Escolha pelo menos uma emoção.';
    for (const emotion of selected) {
      const state = emotions[emotion]!;
      if (state.intensity === null) next[`intensity.${emotion}`] = 'Escolha a intensidade, de 0 a 10.';
      if (emotion === 'OUTRA') {
        const label = state.otherLabel.trim();
        if (!label) next.otherLabel = 'Escreva o nome da emoção.';
        else if (label.length > OTHER_LABEL_MAX) next.otherLabel = `O nome pode ter até ${OTHER_LABEL_MAX} caracteres.`;
      }
    }
    return { ...next, ...validateAlternative(alternative, selected) };
  }

  function stepBelongsToKey(key: string): number {
    if (key === 'situationDate' || key === 'situation' || key.startsWith('external')) return 0;
    if (key === 'automaticThought' || key === 'beliefLevel') return 1;
    if (key === 'emotions' || key === 'otherLabel' || key.startsWith('intensity.')) return 2;
    if (key === 'behavior' || key === 'consequence') return 3;
    return 4;
  }

  function handleNext() {
    const allErrors = validate();
    const stepErrors: Errors = {};
    for (const [key, value] of Object.entries(allErrors)) {
      if (value && stepBelongsToKey(key) === step) stepErrors[key] = value;
    }
    setErrors(stepErrors);
    if (Object.values(stepErrors).some(Boolean)) return;
    setStep((current) => Math.min(current + 1, 4));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (oneThingAtATime && step < 4) {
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

    const alternativeText = alternative.text.trim();
    const after = emotionsAfter(alternative, selected);
    const links = linksFromDrafts(linkDrafts);
    setLinkDrafts(compactLinkDrafts);
    onSubmit({
      situationDate: date,
      situation: texts.situation.trim(),
      // A lista inteira, na ordem da tela (DEC-185). Na edição vai sempre: vazia apaga os links.
      ...((links.length > 0 || initial) && { externalLinks: links }),
      automaticThought: texts.automaticThought.trim(),
      beliefLevel: belief!,
      emotions: selected.map((emotion) => {
        const state = emotions[emotion]!;
        const intensityAfter = after?.find((e) => e.emotion === emotion)?.intensityAfter;
        return {
          emotion,
          intensity: state.intensity!,
          ...(intensityAfter !== undefined && { intensityAfter }),
          ...(emotion === 'OUTRA' && { otherLabel: state.otherLabel.trim() }),
        };
      }),
      behavior: texts.behavior.trim(),
      consequence: texts.consequence.trim(),
      // Vazia: na criação, não vai; na edição, null apaga a que existia.
      ...(alternativeText ? { alternativeExplanation: alternativeText } : initial && { alternativeExplanation: null }),
      mentions: mentions.payload({ ...texts, alternativeExplanation: alternative.text }),
    }, attachment);
  }

  const fieldError = (key: string) => errors[key] ?? apiError?.fields[key];

  const reviewFieldByKey = {
    situation: 'THOUGHT_SITUATION',
    behavior: 'THOUGHT_BEHAVIOR',
    consequence: 'THOUGHT_CONSEQUENCE',
  } as const;

  const textArea = (key: TextKey) => (
    <TextAreaField
      label={FIELD_TEXT[key].label}
      hint={
        key === 'automaticThought' && directLanguage
          ? FIELD_TEXT.automaticThought.directHint
          : FIELD_TEXT[key].hint
      }
      value={texts[key]}
      mention={mentions.field(key, texts[key], (value) => setTexts((current) => ({ ...current, [key]: value })))}
      limit={TEXT_MAX}
      onChange={(e) => setTexts((current) => ({ ...current, [key]: e.target.value }))}
      error={fieldError(key)}
      // Pensamento automático fica explicitamente fora da revisão com IA (DEC-160).
      lightReview={
        key === 'automaticThought'
          ? undefined
          : {
              field: reviewFieldByKey[key],
              onApply: (nextValue) => setTexts((current) => ({ ...current, [key]: nextValue })),
            }
      }
    />
  );

  const showStep = (index: number) => !oneThingAtATime || step === index;
  const isLastStep = !oneThingAtATime || step === 4;

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={pending} className="flex flex-col gap-6">
      <fieldset disabled={pending} className="flex min-w-0 flex-col gap-6">
      {apiError && <Alert tone="attention">{apiError.message}</Alert>}
      <DictationHint />

      {oneThingAtATime && (
        <p role="status" className="text-sm font-medium text-muted">
          Passo {step + 1} de 5
        </p>
      )}

      {showStep(0) && (
        <>
          <TextField
            label={FIELD_TEXT.situationDate.label}
            type="date"
            value={date}
            max={todayInAppZone()}
            onChange={(e) => setDate(e.target.value)}
            error={fieldError('situationDate')}
          />
          {textArea('situation')}
          <ExternalLinksField drafts={linkDrafts} onChange={setLinkDrafts} fieldError={fieldError} />
          <AttachmentDraftField target="thought" sourceId={sourceId} draft={attachment} onChange={setAttachment} />
        </>
      )}

      {showStep(1) && (
        <>
          {textArea('automaticThought')}
          <ScoreField
            label={FIELD_TEXT.beliefLevel.label}
            minLabel={FIELD_TEXT.beliefLevel.min}
            maxLabel={FIELD_TEXT.beliefLevel.max}
            value={belief}
            onChange={setBelief}
            error={fieldError('beliefLevel')}
          />
        </>
      )}

      {showStep(2) && (
        <fieldset
          className="flex flex-col gap-3"
          aria-describedby={fieldError('emotions') ? 'emotions-hint emotions-error' : 'emotions-hint'}
        >
          <legend className="mb-1 font-medium">{FIELD_TEXT.emotions.label}</legend>
          <p id="emotions-hint" className="text-sm text-muted">
            {FIELD_TEXT.emotions.hint}
          </p>
          <div className="flex flex-wrap gap-2">
            {EMOTIONS.map((emotion) => (
              <label key={emotion} className={`flex min-h-11 items-center gap-2 px-3 ${choiceCardClasses}`}>
                <input
                  type="checkbox"
                  checked={Boolean(emotions[emotion])}
                  onChange={(e) => toggleEmotion(emotion, e.target.checked)}
                />
                {EMOTION_LABEL[emotion]}
              </label>
            ))}
          </div>
          {fieldError('emotions') && <FieldError id="emotions-error">{fieldError('emotions')!}</FieldError>}

          {selected.map((emotion) => (
            <div key={emotion} className="flex flex-col gap-3 rounded-md border border-border p-3">
              {emotion === 'OUTRA' && (
                <TextField
                  label="Qual emoção?"
                  value={emotions.OUTRA!.otherLabel}
                  maxLength={OTHER_LABEL_MAX}
                  onChange={(e) => updateEmotion('OUTRA', { otherLabel: e.target.value })}
                  error={fieldError('otherLabel')}
                />
              )}
              <ScoreField
                label={`Intensidade: ${emotion === 'OUTRA' ? emotions.OUTRA!.otherLabel.trim() || 'outra' : EMOTION_LABEL[emotion].toLowerCase()}`}
                minLabel={INTENSITY_TEXT.min}
                maxLabel={INTENSITY_TEXT.max}
                value={emotions[emotion]!.intensity}
                onChange={(intensity) => updateEmotion(emotion, { intensity })}
                error={fieldError(`intensity.${emotion}`)}
              />
            </div>
          ))}
        </fieldset>
      )}

      {showStep(3) && (
        <>
          {textArea('behavior')}
          {textArea('consequence')}
        </>
      )}

      {showStep(4) && (
        <AlternativeFields
          mention={mentions.field('alternativeExplanation', alternative.text, (value) => setAlternative((current) => ({ ...current, text: value })))}
          state={alternative}
          onChange={setAlternative}
          emotions={selected.map((emotion) => ({
            emotion,
            name: emotion === 'OUTRA' ? emotions.OUTRA!.otherLabel.trim() || 'Outra' : emotionName({ emotion, otherLabel: null }),
            before: emotions[emotion]!.intensity,
          }))}
          error={fieldError}
        />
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
