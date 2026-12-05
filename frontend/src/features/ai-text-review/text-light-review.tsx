import { useId, useMemo, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { getApiError } from '../auth/auth-api';
import { useSession } from '../auth/use-session';
import { useAccessibility } from '../profile/use-profile';
import {
  AI_TEXT_REVIEW_ENABLED,
  MIN_REVIEW_CHARS,
  requestTextReview,
  type ReviewableField,
} from './ai-text-review-api';
import { buildReviewHighlightSegments } from './diff-words';

type TextLightReviewProps = {
  field: ReviewableField;
  fieldLabel: string;
  value: string;
  limit?: number;
  onApply: (nextValue: string) => void;
};

type ReviewPanelState =
  | { kind: 'idle' }
  | { kind: 'confirm'; snapshot: string }
  | { kind: 'result'; snapshot: string; reviewedText: string }
  | { kind: 'applied'; previousText: string; appliedText: string };

type NoticeState = {
  tone: 'status' | 'alert';
  text: string;
} | null;

function SparkIcon({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7Z" />
      <path d="M19 15.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5Z" />
    </svg>
  );
}

// Painel embutido logo abaixo do campo de relato longo (Alternativa A, DEC-160).
// Nunca usa type="submit", nunca salva no aparelho e respeita flag, perfil paciente e Linguagem direta.
export function TextLightReview({ field, fieldLabel, value, limit, onApply }: TextLightReviewProps) {
  if (!AI_TEXT_REVIEW_ENABLED) return null;
  return <EnabledTextLightReview field={field} fieldLabel={fieldLabel} value={value} limit={limit} onApply={onApply} />;
}

function EnabledTextLightReview({ field, fieldLabel, value, limit, onApply }: TextLightReviewProps) {
  const { data: user } = useSession();
  const { directLanguage } = useAccessibility();
  const [panel, setPanel] = useState<ReviewPanelState>({ kind: 'idle' });
  const [notice, setNotice] = useState<NoticeState>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const applyBtnRef = useRef<HTMLButtonElement>(null);
  const undoBtnRef = useRef<HTMLButtonElement>(null);
  const hintId = useId();
  const privacyLinkId = useId();

  const mutation = useMutation({
    mutationFn: requestTextReview,
    retry: false,
    gcTime: 0,
  });

  const trimmed = value.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < MIN_REVIEW_CHARS;
  const overLimit = limit !== undefined && trimmed.length > limit;
  const canOpen = trimmed.length >= MIN_REVIEW_CHARS && !overLimit && !mutation.isPending;

  // Se o paciente editou o campo manualmente depois de abrir confirmação ou receber sugestão,
  // tratamos o estado visual como encerrado sem chamar setState em efeito (regra do lint).
  const activePanel = useMemo<ReviewPanelState>(() => {
    if (panel.kind === 'confirm' && panel.snapshot !== value) return { kind: 'idle' };
    if (panel.kind === 'result' && panel.snapshot !== value) return { kind: 'idle' };
    if (panel.kind === 'applied' && panel.appliedText !== value) return { kind: 'idle' };
    return panel;
  }, [panel, value]);

  const segments = useMemo(
    () =>
      activePanel.kind === 'result'
        ? buildReviewHighlightSegments(activePanel.snapshot, activePanel.reviewedText)
        : [],
    [activePanel],
  );

  // Só pacientes usam a revisão nos próprios registros (a API garante 403 para só-terapeutas).
  if (!user?.profiles.patient) return null;
  // Mantém o formulário limpo enquanto o campo ainda está vazio e não há aviso pendente.
  if (trimmed.length === 0 && activePanel.kind === 'idle' && !notice) return null;

  const copy = directLanguage
    ? {
        trigger: 'Revisar ortografia e pontuação (IA)',
        loading: 'Processando revisão…',
        confirmTitle: 'Revisão leve com IA (opcional)',
        confirmBody:
          'Ao autorizar, enviamos apenas este trecho à OpenAI para corrigir ortografia, pontuação e parágrafos, sem alterar suas palavras. Nenhum dado da sua conta é enviado.',
        authorize: 'Autorizar e revisar',
        cancel: 'Cancelar',
        resultTitle: 'Sugestão de revisão leve',
        resultHint: 'Verifique os trechos destacados antes de aplicar no campo.',
        originalHeading: 'Texto original',
        suggestedHeading: 'Com ajustes destacados',
        viewOriginalSummary: 'Ver texto original',
        apply: 'Aplicar revisão',
        keep: 'Manter texto original',
        appliedStatus: 'Revisão aplicada no campo.',
        undo: 'Restaurar texto anterior',
        undoneStatus: 'Texto anterior restaurado.',
        noChanges: 'Nenhuma correção de ortografia ou pontuação sugerida.',
        skippedSensitive: 'Texto mantido sem envio para revisão.',
        rejected: 'Revisão descartada porque alterou palavras além do permitido. Texto mantido.',
        fallbackError: 'Serviço de revisão indisponível. O formulário continua funcionando normalmente.',
        minHint: `Escreva pelo menos ${MIN_REVIEW_CHARS} caracteres para revisar.`,
      }
    : {
        trigger: 'Corrigir escrita e pontuação (IA)',
        loading: 'Revisando sua escrita…',
        confirmTitle: 'Revisão leve com IA (opcional)',
        confirmBody:
          'Ao autorizar, enviamos apenas este trecho à OpenAI para corrigir ortografia, pontuação e parágrafos, sem mudar suas palavras. Nenhum dado da sua conta vai junto.',
        authorize: 'Autorizar e revisar',
        cancel: 'Cancelar',
        resultTitle: 'Sugestão de revisão leve',
        resultHint: 'Confira os trechos destacados antes de aplicar.',
        originalHeading: 'Seu texto original',
        suggestedHeading: 'Com ajustes destacados',
        viewOriginalSummary: 'Ver meu texto original',
        apply: 'Aplicar revisão',
        keep: 'Manter meu texto',
        appliedStatus: 'Revisão aplicada no campo.',
        undo: 'Desfazer revisão',
        undoneStatus: 'Seu texto anterior voltou para o campo.',
        noChanges: 'Seu texto já está bem claro; não sugerimos alterações.',
        skippedSensitive: 'Mantivemos seu texto exatamente como você escreveu.',
        rejected: 'Não consegui revisar sem mexer nas suas palavras. Seu texto continua como você escreveu.',
        fallbackError: 'Não foi possível revisar agora. Você pode continuar escrevendo e salvando normalmente.',
        minHint: `Escreva pelo menos ${MIN_REVIEW_CHARS} caracteres para usar a revisão leve.`,
      };

  function handleOpenConfirm() {
    if (!canOpen) return;
    setNotice(null);
    setPanel({ kind: 'confirm', snapshot: value });
    queueMicrotask(() => confirmBtnRef.current?.focus());
  }

  function handleCancel() {
    setPanel({ kind: 'idle' });
    setNotice(null);
    queueMicrotask(() => triggerRef.current?.focus());
  }

  async function handleAuthorizeAndReview() {
    if (!canOpen) return;
    const snapshot = value;
    setNotice(null);
    try {
      const response = await mutation.mutateAsync({ text: trimmed, field });
      if (response.status === 'OK') {
        setPanel({ kind: 'result', snapshot, reviewedText: response.reviewedText });
        queueMicrotask(() => applyBtnRef.current?.focus());
        return;
      }
      setPanel({ kind: 'idle' });
      if (response.status === 'NO_CHANGES') {
        setNotice({ tone: 'status', text: copy.noChanges });
      } else if (response.status === 'SKIPPED_SENSITIVE') {
        setNotice({ tone: 'status', text: copy.skippedSensitive });
      } else {
        setNotice({ tone: 'status', text: copy.rejected });
      }
      queueMicrotask(() => triggerRef.current?.focus());
    } catch (error) {
      const apiErr = getApiError(error);
      setPanel({ kind: 'idle' });
      setNotice({
        tone: 'alert',
        text: apiErr.status === 429 ? apiErr.message : copy.fallbackError,
      });
      queueMicrotask(() => triggerRef.current?.focus());
    } finally {
      mutation.reset();
    }
  }

  function handleApply() {
    if (activePanel.kind !== 'result') return;
    const { snapshot, reviewedText } = activePanel;
    onApply(reviewedText);
    setPanel({ kind: 'applied', previousText: snapshot, appliedText: reviewedText });
    setNotice({ tone: 'status', text: copy.appliedStatus });
    queueMicrotask(() => undoBtnRef.current?.focus());
  }

  function handleUndo() {
    if (activePanel.kind !== 'applied') return;
    onApply(activePanel.previousText);
    setPanel({ kind: 'idle' });
    setNotice({ tone: 'status', text: copy.undoneStatus });
    queueMicrotask(() => triggerRef.current?.focus());
  }

  return (
    <div className="mt-1 flex flex-col gap-2">
      {activePanel.kind === 'idle' && trimmed.length > 0 && (
        <div className="flex flex-col items-start gap-1">
          <Button
            ref={triggerRef}
            type="button"
            variant="secondary"
            disabled={!canOpen}
            aria-describedby={tooShort ? hintId : undefined}
            onClick={handleOpenConfirm}
            className="max-w-full px-3! py-2 text-left text-sm whitespace-normal"
          >
            <SparkIcon className="size-4 shrink-0" />
            <span>
              {copy.trigger}
              <span className="sr-only"> — {fieldLabel}</span>
            </span>
          </Button>
          {tooShort && (
            <p id={hintId} className="text-sm text-muted">
              {copy.minHint}
            </p>
          )}
        </div>
      )}

      {activePanel.kind === 'confirm' && (
        <section
          aria-label={`${copy.confirmTitle} — ${fieldLabel}`}
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3.5 shadow-soft sm:p-4"
        >
          <div className="flex items-start gap-2">
            <svg
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-primary-text"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-semibold">{copy.confirmTitle}</p>
              <p id={privacyLinkId} className="text-sm text-muted">
                {copy.confirmBody}{' '}
                <a
                  href="/privacidade#ia-registros"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary-text underline underline-offset-4"
                >
                  Aviso de privacidade
                  <span className="sr-only"> (abre em outra aba)</span>
                </a>
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex sm:flex-wrap">
            <Button
              ref={confirmBtnRef}
              type="button"
              disabled={mutation.isPending}
              aria-describedby={privacyLinkId}
              onClick={handleAuthorizeAndReview}
              className="min-w-0 px-3! py-2 text-center text-sm whitespace-normal"
            >
              {mutation.isPending ? copy.loading : copy.authorize}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={mutation.isPending}
              onClick={handleCancel}
              className="min-w-0 px-3! py-2 text-center text-sm whitespace-normal"
            >
              {copy.cancel}
            </Button>
          </div>
        </section>
      )}

      {activePanel.kind === 'result' && (
        <section
          aria-label={`${copy.resultTitle} — ${fieldLabel}`}
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3.5 shadow-soft sm:p-4"
        >
          <div className="space-y-0.5">
            <p className="text-sm font-semibold">{copy.resultTitle}</p>
            <p className="text-sm text-muted">{copy.resultHint}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Computador: coluna lado a lado com o texto original */}
            <div className="hidden min-w-0 flex-col gap-1 rounded-md border border-border bg-bg p-3 sm:flex">
              <p className="text-xs font-semibold text-muted">{copy.originalHeading}</p>
              <p className="text-sm whitespace-pre-wrap break-words">{activePanel.snapshot}</p>
            </div>

            {/* Sugestão com alterações destacadas (texto puro, sem dangerouslySetInnerHTML) */}
            <div className="flex min-w-0 flex-col gap-1 rounded-md border border-border bg-bg p-3">
              <p className="text-xs font-semibold text-muted">{copy.suggestedHeading}</p>
              <p className="text-sm whitespace-pre-wrap break-words">
                {segments.map((segment, index) =>
                  segment.changed ? (
                    <mark
                      key={index}
                      className="rounded-sm bg-primary/15 px-0.5 text-text underline decoration-primary decoration-2 underline-offset-2"
                    >
                      {segment.text}
                    </mark>
                  ) : (
                    <span key={index}>{segment.text}</span>
                  ),
                )}
              </p>
            </div>
          </div>

          {/* Celular: original recolhível preservando o marcador nativo (▶/▼) do details */}
          <details className="rounded-md border border-border bg-bg px-3 py-1 sm:hidden">
            <summary className="min-h-11 cursor-pointer content-center text-sm font-medium text-primary-text">
              {copy.viewOriginalSummary}
            </summary>
            <p className="pb-2.5 text-sm whitespace-pre-wrap break-words text-muted">{activePanel.snapshot}</p>
          </details>

          <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex sm:flex-wrap">
            <Button
              ref={applyBtnRef}
              type="button"
              onClick={handleApply}
              className="min-w-0 px-3! py-2 text-center text-sm whitespace-normal"
            >
              {copy.apply}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleCancel}
              className="min-w-0 px-3! py-2 text-center text-sm whitespace-normal"
            >
              {copy.keep}
            </Button>
          </div>
        </section>
      )}

      {activePanel.kind === 'applied' && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface px-3 py-2">
          <span aria-hidden="true" className="text-sm text-text">
            {copy.appliedStatus}
          </span>
          <Button
            ref={undoBtnRef}
            type="button"
            variant="secondary"
            onClick={handleUndo}
            className="px-3! py-2 text-sm whitespace-normal"
          >
            {copy.undo}
          </Button>
        </div>
      )}

      {/* Região de status sempre montada para leitores de tela anunciarem carregamento e resultados neutros.
          Quando o painel 'applied' já mostra o texto visualmente, mantém o anúncio apenas em sr-only. */}
      <p
        role="status"
        className={
          mutation.isPending || (notice?.tone === 'status' && activePanel.kind !== 'applied')
            ? 'text-sm text-muted'
            : 'sr-only'
        }
      >
        {mutation.isPending ? copy.loading : notice?.tone === 'status' ? notice.text : ''}
      </p>
      {notice?.tone === 'alert' && (
        <p role="alert" className="text-sm text-accent-text">
          {notice.text}
        </p>
      )}
    </div>
  );
}
