import { z } from 'zod';
import type { SynthesisArea } from './ai-synthesis.config.js';

// Consentimento do paciente para a síntese com IA, por vínculo (DEC-152, DEC-169).
export const consentBodySchema = z.strictObject({
  consent: z.boolean(),
  patientVisible: z.boolean().optional(),
});

// As seis seções, na ordem em que aparecem.
export const SECTIONS = [
  'MAIS_APARECE',
  'MUDOU',
  'AJUDA',
  'HIPOTESES',
  'PERGUNTAS',
  'NAO_DA_PARA_CONCLUIR',
] as const;
export type Section = (typeof SECTIONS)[number];

// O tipo de cada afirmação decide o mínimo de fontes (ai-synthesis.config.ts).
export const CLAIM_KINDS = [
  'TEMA',
  'TENDENCIA',
  'EXPLICACAO_ALTERNATIVA',
  'RELACAO_AREAS',
  'HIPOTESE',
  'PERGUNTA',
  'LIMITE',
] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];

// Os tipos que cada seção aceita: uma hipótese nunca aparece como fato, nem um fato como pergunta.
export const SECTION_KINDS: Record<Section, readonly ClaimKind[]> = {
  MAIS_APARECE: ['TEMA'],
  MUDOU: ['TENDENCIA', 'RELACAO_AREAS'],
  AJUDA: ['EXPLICACAO_ALTERNATIVA', 'RELACAO_AREAS', 'TEMA'],
  HIPOTESES: ['HIPOTESE'],
  PERGUNTAS: ['PERGUNTA'],
  NAO_DA_PARA_CONCLUIR: ['LIMITE'],
};

// O que o provedor devolve, ainda sem conferir. O formato é fixo (JSON estrito); os limites de
// tamanho são uma rede a mais, porque a conferência item a item vem depois.
export const rawSynthesisSchema = z.object({
  itens: z
    .array(
      z.object({
        secao: z.enum(SECTIONS),
        tipo: z.enum(CLAIM_KINDS),
        texto: z.string().max(4000),
        fontes: z.array(z.string().max(10)).max(200),
      }),
    )
    .max(60),
  sensiveis: z.array(z.string().max(10)).max(300),
});
export type RawSynthesis = z.infer<typeof rawSynthesisSchema>;

// Uma fonte guardada: a área, o registro e a data, para a tela abrir o registro.
export type SourceRef = { area: SynthesisArea; id: string; date: string };
export type SynthesisItem = { kind: ClaimKind; text: string; sources: SourceRef[] };
export type SynthesisContent = {
  sections: { key: Section; items: SynthesisItem[] }[];
  // Registros que falam de autolesão, suicídio ou morte: a tela mostra uma frase fixa e neutra.
  sensitive: SourceRef[];
};
// Versão curta para o paciente (Fase 2 da #108, DEC-169): apenas seções descritivas, nunca
// hipóteses, perguntas, limites nem bloco de temas sensíveis.
export const PATIENT_SECTIONS = ['MAIS_APARECE', 'MUDOU', 'AJUDA'] as const;
export type PatientSection = (typeof PATIENT_SECTIONS)[number];
export type PatientSynthesisContent = {
  sections: { key: PatientSection; items: SynthesisItem[] }[];
};
// A base que aparece no topo.
export type SynthesisBase = {
  from: string;
  to: string;
  records: number;
  weeks: number;
  areas: SynthesisArea[];
};
