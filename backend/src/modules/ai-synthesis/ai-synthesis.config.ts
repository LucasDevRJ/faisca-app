import type { SharedArea } from '../../generated/prisma/client.js';
import type { PrivacyArea } from '../auth/privacy.js';

// Síntese do período com IA para a psicóloga (DEC-152). Os números são o ponto de partida aprovado
// em 01/12/2026, para rever depois do uso real.

// O período: as 8 semanas que terminam na véspera do dia em que o job roda.
export const WINDOW_DAYS = 56;
// Por vínculo, ficam as 4 sínteses mais recentes; o job apaga as anteriores.
export const KEEP_PER_LINK = 4;
// Muda junto com as instruções do provedor, para saber com qual versão cada síntese foi feita.
export const PROMPT_VERSION = '2026-12-01.1';
// O job começa de madrugada, no horário de São Paulo, e cada vínculo é processado uma vez por dia.
export const RUN_FROM_TIME = '03:00';
// Uma síntese que ficou "gerando" por mais que isso (a API reiniciou no meio) vira "falhou".
export const STALE_GENERATING_MS = 60 * 60 * 1000;

// Base mínima para gerar: abaixo disso, o servidor guarda "base insuficiente" sem chamar a IA.
export const MIN_SPAN_DAYS = 28; // os registros cobrem pelo menos 4 semanas
export const MIN_WEEKS_WITH_RECORDS = 3;
export const MIN_RECORDS = 20;
export const MIN_AREAS = 2;

// Mínimo de cada tipo de afirmação, conferido pelas datas e áreas das próprias fontes citadas.
export const CLAIM_MINIMUMS = {
  // Tema que se repete: 3 vezes, em pelo menos 2 semanas diferentes.
  TEMA: { sources: 3, weeks: 2 },
  // Tendência: 6 registros da mesma área, em pelo menos 3 semanas.
  TENDENCIA: { sameArea: 6, weeks: 3 },
  // Efeito da explicação alternativa: 3 registros com a intensidade antes e depois.
  EXPLICACAO_ALTERNATIVA: { beforeAfter: 3 },
  // Relação entre áreas: 14 dias com dados das duas áreas.
  RELACAO_AREAS: { sharedDays: 14 },
  // Hipótese: 3 registros citados e apoio num item aprovado das seções de cima.
  HIPOTESE: { sources: 3 },
  PERGUNTA: { sources: 1 },
  LIMITE: { sources: 0 },
} as const;

// Intervalo mínimo entre duas sínteses do mesmo vínculo: uma agenda com consultas seguidas (ou
// avulsas todo dia) não gasta o teto mensal de todos.
export const MIN_DAYS_BETWEEN = 6;

// Limites do envio, para o custo e a memória: cada texto é cortado, e acima do total saem os
// registros mais antigos (a base passa a contar só os enviados).
export const MAX_RECORDS_SENT = 400;
export const MAX_FIELD_CHARS = 800;
export const MAX_PAYLOAD_CHARS = 150_000;

export const MAX_ITEM_CHARS = 400;
export const MAX_ITEMS_PER_SECTION = 5;

// As áreas que vão para a síntese. Ficam de fora os remédios (a síntese nunca fala de medicação), o
// "Sobre mim" (#386), a agenda, as fotos e os vídeos.
export const SYNTHESIS_AREAS = [
  'THOUGHT_RECORDS',
  'TENSION_EPISODES',
  'ACTIONS',
  'ACTIVITIES',
  'PLANS',
  'TASKS',
  'SLEEP_MOOD',
] as const satisfies readonly SharedArea[];
export type SynthesisArea = (typeof SYNTHESIS_AREAS)[number];

// O aceite do aviso que cada área pede (as Atividades não pedem nenhum, DEC-097).
export const SYNTHESIS_PRIVACY: Record<SynthesisArea, PrivacyArea | null> = {
  THOUGHT_RECORDS: 'thoughtRecords',
  TENSION_EPISODES: 'tensionEpisodes',
  ACTIONS: 'actions',
  ACTIVITIES: null,
  PLANS: 'plans',
  TASKS: 'tasks',
  SLEEP_MOOD: 'sleepMood',
};
