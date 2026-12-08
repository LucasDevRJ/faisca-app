import { env } from '../../config/env.js';

// Card de Novidades (DEC-054): avisa uma melhoria do app uma vez, até a pessoa tocar em "Entendi".
// Os textos ficam no front; a API só diz qual novidade a pessoa ainda não viu. Para anunciar outra
// melhoria, acrescente o id no fim da lista, com o público, e o texto no front.
// - 2026-10-explicacao-alternativa: explicação alternativa e "como me sinto agora" no RPD (todos).
// - 2026-10-lido: marcas de leitura da terapeuta (DEC-058), só para a terapeuta.
// - 2026-10-fotos-acao: fotos nas ações avaliadas (DEC-065), para todos.
// - 2026-10-copias-seguranca: cópias de segurança e aviso de privacidade versão 7 (DEC-078), para todos.
// - 2026-10-mural: mural de avisos da terapeuta (DEC-080), para todos.
// - 2026-11-sobre-mim: "Sobre mim" do paciente (DEC-082), só para quem é paciente.
// - 2026-11-lembretes: lembretes de manhã e de noite por e-mail ou notificação (DEC-090), só para paciente.
// - 2026-11-meus-planos: Meus Planos (DEC-095), para paciente e terapeuta.
// - 2026-11-fotos-atividades: fotos nas atividades (DEC-104), para paciente e terapeuta.
// - 2026-11-tarefas: Tarefas e respostas do paciente (DEC-106), para paciente e terapeuta.
// - 2026-11-sono-humor: Sono, humor e remédio do dia (DEC-108), para paciente e terapeuta.
// - 2026-11-comunidade: comunidade de apoio entre pacientes (DEC-113), para paciente e psicóloga.
// - 2026-11-remedios: Remédios e o que sinto (DEC-115), para paciente e terapeuta.
// - 2026-11-novidades-email: avisos de novidades importantes por e-mail (DEC-119), para todos.
// - 2026-11-lido-paciente: ver quando a profissional leu (DEC-118), só para paciente: é ele quem pede,
//   e a profissional fica sabendo pelo aviso do pedido.
// - 2026-11-destacar-atividade: destacar uma atividade para a profissional (DEC-147), só para paciente:
//   é ele quem destaca, e a profissional vê a etiqueta na própria atividade.
// - 2026-12-sintese-ia: Síntese do período com IA (DEC-152, DEC-166), só para psicóloga e só com
//   AI_SYNTHESIS_ENABLED ligada.
export const ANNOUNCEMENTS = [
  '2026-10-explicacao-alternativa',
  '2026-10-lido',
  '2026-10-fotos-acao',
  '2026-10-copias-seguranca',
  '2026-10-mural',
  '2026-11-sobre-mim',
  '2026-11-lembretes',
  '2026-11-meus-planos',
  '2026-11-fotos-atividades',
  '2026-11-tarefas',
  '2026-11-sono-humor',
  '2026-11-comunidade',
  '2026-11-remedios',
  '2026-11-novidades-email',
  '2026-11-lido-paciente',
  '2026-11-destacar-atividade',
  '2026-12-sintese-ia',
] as const;

export type Announcement = (typeof ANNOUNCEMENTS)[number];

// Para quem é cada novidade (DEC-058, DEC-166): uma melhoria só da terapeuta (ou só da psicóloga)
// não pode esconder, de quem é só paciente ou psiquiatra, uma novidade anterior ainda não vista.
export type Audience = 'TODOS' | 'TERAPEUTA' | 'PSICOLOGA' | 'PACIENTE';
const AUDIENCE: Record<Announcement, Audience> = {
  '2026-10-explicacao-alternativa': 'TODOS',
  '2026-10-lido': 'TERAPEUTA',
  '2026-10-fotos-acao': 'TODOS',
  '2026-10-copias-seguranca': 'TODOS',
  '2026-10-mural': 'TODOS',
  '2026-11-sobre-mim': 'PACIENTE',
  '2026-11-lembretes': 'PACIENTE',
  '2026-11-meus-planos': 'TODOS',
  '2026-11-fotos-atividades': 'TODOS',
  '2026-11-tarefas': 'TODOS',
  '2026-11-sono-humor': 'TODOS',
  '2026-11-comunidade': 'TODOS',
  '2026-11-remedios': 'TODOS',
  '2026-11-novidades-email': 'TODOS',
  '2026-11-lido-paciente': 'PACIENTE',
  '2026-11-destacar-atividade': 'PACIENTE',
  '2026-12-sintese-ia': 'PSICOLOGA',
};

// Só novidades importantes recebem e-mail. Correções pequenas e mudanças internas continuam
// apenas no card e no histórico. O texto é fixo, sem dados do usuário nem conteúdo clínico.
export const EMAIL_ANNOUNCEMENTS = {
  '2026-11-novidades-email': {
    subject: 'Uma novidade importante no Faísca',
    title: 'Avisos por e-mail sobre novidades',
    summary: 'Agora você pode receber por e-mail um aviso breve quando uma novidade importante do Faísca entrar no ar.',
  },
} as const satisfies Partial<Record<Announcement, { subject: string; title: string; summary: string }>>;

export type Profiles = {
  patient: boolean;
  therapist: boolean;
  professionalKind?: 'PSICOLOGIA' | 'PSIQUIATRIA' | null;
};

export type AnnouncementFlags = { aiSynthesisEnabled?: boolean };

export function announcementAudience(announcement: Announcement): Audience {
  return AUDIENCE[announcement];
}

function isEnabled(announcement: Announcement, flags?: AnnouncementFlags): boolean {
  if (announcement === '2026-12-sintese-ia') {
    return flags?.aiSynthesisEnabled ?? env.AI_SYNTHESIS_ENABLED === 'true';
  }
  return true;
}

// A mais nova disponível com as flags atuais: conta nova nasce com ela vista, porque já conhece o
// app como ele está; uma novidade atrás de flag desligada fica de fora até a flag ligar (DEC-166).
export function currentAnnouncement(flags?: AnnouncementFlags): Announcement {
  for (let i = ANNOUNCEMENTS.length - 1; i >= 0; i--) {
    const announcement = ANNOUNCEMENTS[i]!;
    if (isEnabled(announcement, flags)) return announcement;
  }
  return ANNOUNCEMENTS[0];
}

export const CURRENT_ANNOUNCEMENT: Announcement = currentAnnouncement();

function isFor(announcement: Announcement, profiles: Profiles): boolean {
  const audience = AUDIENCE[announcement];
  if (audience === 'PACIENTE') return profiles.patient;
  if (audience === 'PSICOLOGA') return profiles.therapist && profiles.professionalKind === 'PSICOLOGIA';
  return audience === 'TODOS' || profiles.therapist;
}

// A novidade mais recente que vale para o perfil da pessoa e que veio depois da última que ela
// viu. Só uma aparece: quem não viu uma antiga não precisa mais dela.
export function pendingAnnouncement(
  seen: string | null,
  profiles: Profiles,
  flags?: AnnouncementFlags,
): Announcement | null {
  const seenIndex = ANNOUNCEMENTS.indexOf(seen as Announcement);
  for (let i = ANNOUNCEMENTS.length - 1; i > seenIndex; i--) {
    const announcement = ANNOUNCEMENTS[i]!;
    if (isEnabled(announcement, flags) && isFor(announcement, profiles)) return announcement;
  }
  return null;
}
