import { api } from '../../lib/api';

// Revisão leve opcional com IA nos relatos longos do paciente (DEC-160).
// Começa desligada por flag e espelha o contrato da API (PR 1).

export const AI_TEXT_REVIEW_ENABLED = import.meta.env.VITE_AI_TEXT_REVIEW_ENABLED === 'true';
export const TEXT_REVIEW_CONSENT_VERSION = 'ai-own-records-2026-12-04';
export const MIN_REVIEW_CHARS = 20;

export type ReviewableField =
  | 'ACTIVITY_OBSERVATION'
  | 'ACTION_OBSERVATION'
  | 'THOUGHT_SITUATION'
  | 'THOUGHT_BEHAVIOR'
  | 'THOUGHT_CONSEQUENCE'
  | 'THOUGHT_ALTERNATIVE'
  | 'TENSION_SITUATION'
  | 'TENSION_BEHAVIOR'
  | 'TENSION_CONSEQUENCE'
  | 'TASK_DESCRIPTION'
  | 'TASK_RESPONSE'
  | 'PLAN_ANSWER';

export type TextReviewResponse =
  | { status: 'OK'; reviewedText: string; changed: true }
  | { status: 'NO_CHANGES'; reviewedText: string; changed: false; message: string }
  | { status: 'SKIPPED_SENSITIVE'; reviewedText: null; changed: false; message: string }
  | { status: 'REJECTED'; reviewedText: null; changed: false; message: string };

export async function requestTextReview(input: {
  text: string;
  field: ReviewableField;
}): Promise<TextReviewResponse> {
  const { data: token } = await api.get<{ csrfToken: string }>('/ai-text-review/csrf');
  const { data } = await api.post<TextReviewResponse>(
    '/ai-text-review/review',
    {
      text: input.text,
      field: input.field,
      accepted: true,
      consentVersion: TEXT_REVIEW_CONSENT_VERSION,
    },
    {
      timeout: 30_000,
      headers: { 'X-CSRF-Token': token.csrfToken },
    },
  );
  return data;
}
