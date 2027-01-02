import { EMOTION_LABEL } from '../thought-records/thought-record-labels';
import type { Emotion } from '../thought-records/thought-records-api';

const VALUE_LABELS: Record<string, string> = {
  PLANEJADA: 'Planejada', PENDENTE: 'Pendente', CONCLUIDA: 'Concluída', NAO_REALIZADA: 'Não realizada',
  AVALIADA: 'Avaliada', PRAZER: 'Prazer', CONEXAO: 'Conexão', REALIZACAO: 'Realização',
  TOMOU: 'Tomou como combinado', ESQUECEU_ALGUM: 'Esqueceu algum', NAO_TOMOU: 'Hoje não tomou',
  RESPONDIDA: 'Respondida', NAO_CONSEGUI: 'Não consegui fazer', NAO_FAZ_SENTIDO: 'Não faz sentido para mim agora',
};

const FIELD_LABELS: Record<string, string> = {
  name: 'Registro', status: 'Situação', observation: 'Observação', wantBefore: 'Vontade antes', pleasure: 'Prazer',
  achievement: 'Realização', situation: 'Situação', automaticThought: 'Pensamento automático', beliefLevel: 'Crença',
  emotions: 'Emoções', behavior: 'O que fiz', consequence: 'O que aconteceu depois', alternativeExplanation: 'Explicação alternativa',
  tensionLevel: 'Tensão', vocalizeUrge: 'Vontade de vocalizar', category: 'Tipo', expectation: 'Expectativa antes',
  aboutMe: 'Sobre mim', goals: 'O que gostaria de trabalhar', habits: 'Hábitos', planId: 'Plano', planTitle: 'Plano',
  questions: 'Perguntas', answers: 'Respostas', entryTime: 'Horário', title: 'Título', description: 'Tarefa combinada',
  responseText: 'Resposta', responseStatus: 'Como foi', moodWord: 'Palavra para o dia', sleepQuality: 'Sono',
  mood: 'Humor', bedTime: 'Hora em que deitou', wakeTime: 'Hora em que acordou', medication: 'Remédio',
};

export function contentValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (item && typeof item === 'object') {
        const emotion = item as Record<string, unknown>;
        // O nome da emoção em texto ("Tristeza"), nunca o código; "Outra" com o nome que a pessoa escreveu.
        const name = typeof emotion.label === 'string' && emotion.label
          ? emotion.label
          : EMOTION_LABEL[emotion.emotion as Emotion] ?? String(emotion.emotion);
        return `${name} · intensidade ${String(emotion.intensity)}${emotion.intensityAfter === null || emotion.intensityAfter === undefined ? '' : ` · depois ${String(emotion.intensityAfter)}`}`;
      }
      return String(item);
    }).filter(Boolean).join('; ');
  }
  if (value === null || value === undefined || value === '') return '';
  return VALUE_LABELS[String(value)] ?? String(value);
}

export function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? key;
}

// Campos legíveis para prévia dentro do seletor: pula planId (UUID interno) e valores vazios.
export function previewContentEntries(content: Record<string, unknown>): { key: string; label: string; text: string }[] {
  const entries: { key: string; label: string; text: string }[] = [];
  for (const [key, value] of Object.entries(content)) {
    if (key === 'planId') continue;
    const text = contentValue(value);
    if (text) entries.push({ key, label: fieldLabel(key), text });
  }
  return entries;
}
