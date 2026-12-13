import { SYNTHESIS_AREAS, SYNTHESIS_PRIVACY, type SynthesisArea } from '../ai-synthesis/ai-synthesis.config.js';
import type { PrivacyArea } from '../auth/privacy.js';

// Minha jornada com IA (DEC-173): leitura longitudinal sob demanda do próprio paciente.

export const JOURNEY_PROMPT_VERSION = '2026-12-13.1';
// Por conta, ficam até as 4 leituras mais recentes; as anteriores são apagadas.
export const JOURNEY_KEEP_PER_USER = 4;
// Intervalo mínimo (em dias) entre duas leituras PRONTA da mesma conta.
export const JOURNEY_MIN_DAYS_BETWEEN = 30;
// Uma leitura que ficou GERANDO por mais que isso (API reiniciou no meio) vira FALHOU.
export const JOURNEY_STALE_GENERATING_MS = 60 * 60 * 1000;

// Base mínima para gerar: abaixo disso, o servidor devolve BASE_INSUFICIENTE sem chamar a IA.
export const JOURNEY_MIN_SPAN_DAYS = 60;
export const JOURNEY_MIN_MONTHS = 2;
export const JOURNEY_MIN_RECORDS = 20;
export const JOURNEY_MIN_AREAS = 2;

// Limites do envio para controlar custo e qualidade do contexto.
export const JOURNEY_RECENT_WINDOW_DAYS = 56;
export const JOURNEY_MAX_RECORDS_SENT = 350;
export const JOURNEY_MAX_FIELD_CHARS = 800;
export const JOURNEY_MAX_PAYLOAD_CHARS = 150_000;

export const JOURNEY_MAX_ITEM_CHARS = 450;
export const JOURNEY_MAX_ITEMS_PER_SECTION = 5;

// As 7 áreas clínicas da síntese; o "Sobre mim" entra à parte como contexto pessoal (sem remédios,
// agenda, fotos ou vídeos).
export const JOURNEY_AREAS = SYNTHESIS_AREAS;
export type JourneyRecordArea = SynthesisArea;
export type JourneySourceArea = JourneyRecordArea | 'ABOUT_ME';

export const JOURNEY_AREA_PRIVACY: Record<JourneyRecordArea, PrivacyArea | null> = SYNTHESIS_PRIVACY;
