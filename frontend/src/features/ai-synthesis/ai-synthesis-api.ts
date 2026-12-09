import { api } from '../../lib/api';

// Síntese do período com IA (DEC-152, DEC-157, DEC-158). Quem gera é o servidor; a psicóloga só lê, e
// o paciente liga ou desliga por vínculo.

export type SynthesisArea =
  | 'THOUGHT_RECORDS'
  | 'TENSION_EPISODES'
  | 'ACTIONS'
  | 'ACTIVITIES'
  | 'PLANS'
  | 'TASKS'
  | 'SLEEP_MOOD';

export type SynthesisSectionKey =
  | 'MAIS_APARECE'
  | 'MUDOU'
  | 'AJUDA'
  | 'HIPOTESES'
  | 'PERGUNTAS'
  | 'NAO_DA_PARA_CONCLUIR';

// A fonte de cada afirmação: a área, o registro e o dia, para abrir o registro na aba certa.
export type SourceRef = { area: SynthesisArea; id: string; date: string };
export type SynthesisItem = { kind: string; text: string; sources: SourceRef[] };
export type SynthesisContent = {
  sections: { key: SynthesisSectionKey; items: SynthesisItem[] }[];
  // Registros que falam de autolesão, suicídio ou morte: só uma frase fixa com os links.
  sensitive: SourceRef[];
};
export type SynthesisBase = { from: string; to: string; records: number; weeks: number; areas: SynthesisArea[] };
export type Synthesis = {
  id: string;
  periodFrom: string;
  periodTo: string;
  status: 'PRONTA' | 'BASE_INSUFICIENTE' | 'FALHOU';
  generatedAt: string | null;
  base: SynthesisBase | null;
  content: SynthesisContent | null;
};

export type AiSynthesisConsent = 'ON' | 'OFF';

export type PatientSynthesisSectionKey = 'MAIS_APARECE' | 'MUDOU' | 'AJUDA';
export type PatientSynthesis = {
  id: string;
  linkId: string;
  periodFrom: string;
  periodTo: string;
  generatedAt: string | null;
  base: SynthesisBase | null;
  content: {
    sections: { key: PatientSynthesisSectionKey; items: SynthesisItem[] }[];
  };
};

export async function fetchSyntheses(patientId: string): Promise<Synthesis[]> {
  const { data } = await api.get<{ syntheses: Synthesis[] }>(`/therapist/patients/${patientId}/ai-synthesis`);
  return data.syntheses;
}

export async function fetchOwnSyntheses(): Promise<PatientSynthesis[]> {
  const { data } = await api.get<{ syntheses: PatientSynthesis[] }>('/ai-synthesis');
  return data.syntheses;
}

export async function setAiSynthesisConsent(
  linkId: string,
  consent: boolean,
  patientVisible?: boolean,
): Promise<{ aiSynthesis: AiSynthesisConsent; aiSynthesisPatientVisible?: boolean }> {
  const body = patientVisible === undefined ? { consent } : { consent, patientVisible };
  const { data } = await api.put<{ aiSynthesis: AiSynthesisConsent; aiSynthesisPatientVisible?: boolean }>(
    `/link/${linkId}/ai-synthesis`,
    body,
  );
  return data;
}
