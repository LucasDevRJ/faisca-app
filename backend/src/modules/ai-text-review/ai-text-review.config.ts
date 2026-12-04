// Revisão leve opcional com IA nos textos do paciente (DEC-160).
// Constantes puras do módulo (sem importar o provedor para evitar ciclo com o schema Zod).

export const TEXT_REVIEW_CONSENT_VERSION = 'ai-own-records-2026-12-04';
export const TEXT_REVIEW_PROMPT_VERSION = '2026-12-04.1';
export const MIN_REVIEW_CHARS = 20;

// Os 6 grupos de relato longo habilitados. Ficam explicitamente de fora o pensamento automático
// do RPD (frase literal central na TCC) e o "Sobre mim" (etapa posterior).
export const REVIEWABLE_FIELD_LIMITS = {
  ACTIVITY_OBSERVATION: 5000,
  ACTION_OBSERVATION: 5000,
  THOUGHT_SITUATION: 5000,
  THOUGHT_BEHAVIOR: 5000,
  THOUGHT_CONSEQUENCE: 5000,
  THOUGHT_ALTERNATIVE: 5000,
  TENSION_SITUATION: 5000,
  TENSION_BEHAVIOR: 5000,
  TENSION_CONSEQUENCE: 5000,
  TASK_DESCRIPTION: 5000,
  TASK_RESPONSE: 10000,
  PLAN_ANSWER: 5000,
} as const;

export type ReviewableField = keyof typeof REVIEWABLE_FIELD_LIMITS;

export const REVIEWABLE_FIELDS = Object.keys(REVIEWABLE_FIELD_LIMITS) as [ReviewableField, ...ReviewableField[]];
