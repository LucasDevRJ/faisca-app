import type { ProfessionalKind, SharedArea } from './links-api';

// Textos das profissionais e das áreas que o paciente libera para cada uma (DEC-097, DEC-098).

export const KIND_LABEL: Record<ProfessionalKind, string> = {
  PSICOLOGIA: 'Psicóloga',
  PSIQUIATRIA: 'Psiquiatra',
};

export const AREA_LABEL: Record<SharedArea, string> = {
  ACTIVITIES: 'Atividades',
  ACTIVITY_PHOTOS: 'Fotos das atividades',
  ACTIVITY_VIDEOS: 'Vídeos e GIFs das atividades',
  THOUGHT_RECORDS: 'Pensamentos',
  THOUGHT_ATTACHMENTS: 'Imagens e GIFs de Pensamentos',
  TENSION_EPISODES: 'Tensão',
  TENSION_ATTACHMENTS: 'Imagens e GIFs de Tensão',
  ACTIONS: 'Ação',
  ACTION_PHOTOS: 'Fotos da Ação',
  ACTION_VIDEOS: 'Vídeos da Ação',
  ABOUT_ME: '“Sobre mim”',
  APPOINTMENTS: 'Agenda de consultas (com os motivos)',
  PLANS: 'Meus Planos',
  TASKS: 'Tarefas',
  SLEEP_MOOD: 'Sono e humor',
  MEDICATION: 'Remédio (se tomou como combinado)',
  MEDICATIONS: 'Remédios e o que sinto (nome, dose, mudanças e o que sente)',
};

// O primeiro nome, para os textos curtos ("O que Ana pode ver").
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
