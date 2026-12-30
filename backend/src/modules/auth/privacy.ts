import { AppError } from '../../errors/app-error.js';
import { env } from '../../config/env.js';

// Versões do aviso de privacidade (DEC-036), da mais antiga para a mais nova. A última é a atual,
// gravada no cadastro e no novo aceite. Muda junto com o texto da página /privacidade no front
// (frontend/src/pages/privacy-page.tsx).
// - 2026-10: primeira versão, aceita no cadastro.
// - 2026-10.2: entra o Registro de Pensamentos (DEC-039).
// - 2026-10.3: entram os Episódios de tensão (DEC-042).
// - 2026-10.4: entra a agenda, com hora, motivos e pausas (DEC-045).
// - 2026-10.5: entra a Ação (DEC-051).
// - 2026-10.6: entram as fotos da Ação (DEC-064).
// - 2026-10.7: entram as cópias de segurança (DEC-075, DEC-078). Sem área nova: nada é bloqueado.
// - 2026-11: entra o "Sobre mim" (DEC-081).
// - 2026-11.2: entra o Meus Planos (DEC-094).
// - 2026-11.3: dados da verificação em duas etapas, mensagens ao suporte (Zoho Mail) e o contato
//   suporte@ (DEC-096). Sem área nova: nada é bloqueado.
// - 2026-11.4: até duas profissionais (psicóloga e psiquiatra), cada uma vendo só as áreas que o
//   paciente escolhe (DEC-097, DEC-098). Sem área nova: nada é bloqueado.
// - 2026-11.5: entram as fotos nas atividades (DEC-103), com área própria.
// - 2026-11.6: entram as Tarefas e suas respostas (DEC-106), com área própria.
// - 2026-11.7: entram o Sono e humor e o Remédio do dia (DEC-107), cada um com área própria.
// - 2026-11.8: entra a Comunidade de apoio entre pacientes (DEC-113), com área própria.
// - 2026-11.9: entram os remédios, as mudanças e o que o paciente sente (DEC-114), com área própria.
// - 2026-11.10: o paciente pode pedir para ver quando a profissional leu, e ela pode ativar (DEC-117).
//   A área cobre o pedido, a resposta dela e o que o paciente vê.
// - 2026-11.12: as Mensagens guardam também até quando cada pessoa viu a conversa (DEC-127). Sem área
//   nova: nada é bloqueado. O registro apontado em "Sobre um registro" (DEC-128) terá versão própria,
//   para o aviso não citar algo que ainda não está no ar (revisor-regras).
// - 2026-11.13: as Mensagens guardam também o registro apontado no assunto "Sobre um registro"
//   (DEC-128), só a referência. Sem área nova: nada é bloqueado.
// - 2026-12.1: entra a Síntese do período com IA para a psicóloga (DEC-152), com área própria: o
//   envio dos registros à OpenAI, o que fica guardado e como revogar.
// - 2026-12.2: entra a conversa dentro do app entre profissional e equipe do Faísca (DEC-156), com
//   área própria (teamSupport).
// - 2026-12.1, 2026-12.5 e 2026-12.6: a síntese com IA sobre cada base da conversa com a equipe
//   (DEC-158): 12.1 = 12.2 + síntese, 12.5 = 12.3 + síntese e 12.6 = 12.4 + síntese. Cada uma só
//   libera as áreas que o próprio texto mostra.
export const PRIVACY_VERSIONS = [
  '2026-10',
  '2026-10.2',
  '2026-10.3',
  '2026-10.4',
  '2026-10.5',
  '2026-10.6',
  '2026-10.7',
  '2026-11',
  '2026-11.2',
  '2026-11.3',
  '2026-11.4',
  '2026-11.5',
  '2026-11.6',
  '2026-11.7',
  '2026-11.8',
  '2026-11.9',
  '2026-11.10',
  '2026-11.11',
  '2026-11.12',
  '2026-11.13',
  '2026-11.14',
  '2026-11.15',
  '2026-11.16',
  // Conversa com a equipe (DEC-156): cada variação representa exatamente o texto exibido em
  // /privacidade conforme as flags de vídeo/ajuda, todas antes da 2026-12.1 (Síntese com IA, ainda
  // não publicada) para nunca conceder aceite implícito de áreas fora do texto exibido.
  '2026-12.2',
  '2026-12.3',
  '2026-12.4',
  '2026-12.1',
  // Síntese com IA sobre cada base (DEC-158): 2026-12.1 = 12.2 + síntese, 2026-12.5 = 12.3 +
  // síntese, 2026-12.6 = 12.4 + síntese. Viram a atual com AI_SYNTHESIS_ENABLED.
  '2026-12.5',
  '2026-12.6',
  // Minha jornada com IA (DEC-173): leitura longitudinal sob demanda do próprio paciente, incluindo
  // "Sobre mim". 2026-12.7 e 2026-12.8 são do aviso próprio do Consultório (DEC-170, DEC-172).
  '2026-12.9',
  // Compartilhamento opcional de "Minha jornada com IA" com a psicóloga vinculada (DEC-174).
  '2026-12.10',
  // Imagens e GIFs: uma versão por combinação de áreas já exibidas.
  '2026-12.13',
  '2026-12.14',
  '2026-12.15',
  '2026-12.16',
  '2026-12.17',
  '2026-12.18',
  '2026-12.19',
  '2026-12.20', // União com o aceite anterior à partilha da jornada.
  // Galeria das atividades e metadados opcionais sobre cada foto/GIF.
  '2026-12.40', '2026-12.41', '2026-12.42', '2026-12.43',
  '2026-12.44', '2026-12.45', '2026-12.46', '2026-12.47',
  '2026-12.48', '2026-12.49', '2026-12.50', '2026-12.51',
  '2026-12.52', '2026-12.53', '2026-12.54', '2026-12.55',
] as const;

export type PrivacyVersion = (typeof PRIVACY_VERSIONS)[number];

// A versão atual: a que o cadastro e o novo aceite gravam e a que o app pede. Fica explícita, e não
// "a última da lista", porque a API conhece uma versão antes de o texto dela estar no ar (DEC-064):
// a 2026-10.6 (fotos da Ação) só virou a atual no PR das telas, junto com o texto do aviso
// (DEC-065). Sem isso, alguém aceitaria uma versão cujo texto ainda não viu. O mesmo vale para a
// 2026-11 ("Sobre mim", DEC-081): conhecida antes, virou a atual no PR das telas (DEC-082). E
// para a 2026-11.2 (Meus Planos, DEC-094): conhecida na API, virou a atual no PR das telas (DEC-095).
// A 2026-11.3 (DEC-096) e a 2026-11.4 (DEC-098) entraram de uma vez, API e texto no mesmo PR.
// A 2026-11.5 (fotos das atividades, DEC-103) foi conhecida na API antes e virou a atual no PR das
// telas, com o texto (DEC-104). A 2026-11.6 (Tarefas, DEC-106) segue o mesmo fluxo, e a 2026-11.7
// (sono, humor e remédio, DEC-107) também: conhecida na API, vira a atual no PR das telas (DEC-108).
// A 2026-11.8 (Comunidade, DEC-113) entrou com API e texto no mesmo PR. A 2026-11.9 (remédios e o que
// sinto, DEC-114) foi conhecida na API antes e virou a atual no PR das telas, com o texto (DEC-115).
// A 2026-11.10 ("Lido" para o paciente, DEC-117) seguiu o mesmo fluxo: virou a atual no PR das telas,
// com o texto (DEC-118).
export const MESSAGES_PRIVACY_VERSION: PrivacyVersion = '2026-11.11';
// A 2026-11.12 (DEC-127, o "visto" das Mensagens) virou a atual no PR das telas, com o texto.
// A 2026-11.13 (DEC-128, o registro apontado nas Mensagens) virou a atual no PR das telas, com o texto.
export const ACTION_VIDEOS_PRIVACY_VERSION: PrivacyVersion = '2026-11.14';
export const ACTIVITY_VIDEOS_PRIVACY_VERSION: PrivacyVersion = '2026-11.15';
// A 2026-12.2 (DEC-156, conversa com a equipe) já tem texto em /privacidade; quando flags de vídeo
// ou ajuda estão ativas, o texto exibido inclui também essas áreas (.3 com actionVideos; .4 com
// activityVideos/ajuda), mantendo correspondência exata entre versão gravada e texto lido (DEC-105).
export const TEAM_SUPPORT_PRIVACY_VERSION: PrivacyVersion = '2026-12.2';
export const TEAM_SUPPORT_ACTION_VIDEOS_PRIVACY_VERSION: PrivacyVersion = '2026-12.3';
export const TEAM_SUPPORT_ACTIVITY_VIDEOS_PRIVACY_VERSION: PrivacyVersion = '2026-12.4';
// Síntese com IA (DEC-152, DEC-158): uma variação sobre cada base, para o aceite nunca cobrir uma
// área que o texto mostrado não cita. A 2026-12.1 é a menor e é a que a área aiSynthesis exige.
export const AI_SYNTHESIS_PRIVACY_VERSION: PrivacyVersion = '2026-12.1';
export const AI_SYNTHESIS_ACTION_VIDEOS_PRIVACY_VERSION: PrivacyVersion = '2026-12.5';
export const AI_SYNTHESIS_ACTIVITY_VIDEOS_PRIVACY_VERSION: PrivacyVersion = '2026-12.6';
export const AI_JOURNEY_PRIVACY_VERSION: PrivacyVersion = '2026-12.9';
export const AI_JOURNEY_SHARE_PRIVACY_VERSION: PrivacyVersion = '2026-12.10';
const ACTIVITY_VIDEOS_SHOWN = env.HELP_ASSISTANT_ENABLED === 'true' || env.ACTIVITY_VIDEOS_ENABLED === 'true';
const ACTION_VIDEOS_SHOWN = ACTIVITY_VIDEOS_SHOWN || env.ACTION_VIDEOS_ENABLED === 'true';
// A versão sem a síntese: a atual enquanto ela está desligada. Com ela ligada, o aceite desta ainda é
// gravado (um app que ainda mostra o texto anterior), sem liberar a síntese.
export const BASE_PRIVACY_VERSION: PrivacyVersion = ACTIVITY_VIDEOS_SHOWN
  ? TEAM_SUPPORT_ACTIVITY_VIDEOS_PRIVACY_VERSION
  : ACTION_VIDEOS_SHOWN
    ? TEAM_SUPPORT_ACTION_VIDEOS_PRIVACY_VERSION
    : TEAM_SUPPORT_PRIVACY_VERSION;
const PREVIOUS_PRIVACY_VERSION: PrivacyVersion =
  env.AI_JOURNEY_ENABLED === 'true'
    ? AI_JOURNEY_SHARE_PRIVACY_VERSION
    : env.AI_SYNTHESIS_ENABLED !== 'true'
      ? BASE_PRIVACY_VERSION
      : ACTIVITY_VIDEOS_SHOWN
        ? AI_SYNTHESIS_ACTIVITY_VIDEOS_PRIVACY_VERSION
        : ACTION_VIDEOS_SHOWN
          ? AI_SYNTHESIS_ACTION_VIDEOS_PRIVACY_VERSION
          : AI_SYNTHESIS_PRIVACY_VERSION;

const ATTACHMENT_VERSIONS = {
  '2026-12.2': '2026-12.13',
  '2026-12.3': '2026-12.14',
  '2026-12.4': '2026-12.15',
  '2026-12.1': '2026-12.16',
  '2026-12.5': '2026-12.17',
  '2026-12.6': '2026-12.18',
  '2026-12.9': '2026-12.20',
  '2026-12.10': '2026-12.19',
} as const;
type AttachmentBase = keyof typeof ATTACHMENT_VERSIONS;
function attachmentBase(version: string | null): AttachmentBase | undefined {
  return (Object.keys(ATTACHMENT_VERSIONS) as AttachmentBase[]).find((base) => ATTACHMENT_VERSIONS[base] === version);
}
const ATTACHMENT_PRIVACY_VERSION: PrivacyVersion = env.RECORD_ATTACHMENTS_ENABLED === 'true'
  ? ATTACHMENT_VERSIONS[PREVIOUS_PRIVACY_VERSION as AttachmentBase]
  : PREVIOUS_PRIVACY_VERSION;
const GALLERY_VERSIONS = {
  '2026-12.2': '2026-12.40', '2026-12.3': '2026-12.41', '2026-12.4': '2026-12.42',
  '2026-12.1': '2026-12.43', '2026-12.5': '2026-12.44', '2026-12.6': '2026-12.45',
  '2026-12.9': '2026-12.46', '2026-12.10': '2026-12.47',
  '2026-12.13': '2026-12.48', '2026-12.14': '2026-12.49', '2026-12.15': '2026-12.50',
  '2026-12.16': '2026-12.51', '2026-12.17': '2026-12.52', '2026-12.18': '2026-12.53',
  '2026-12.20': '2026-12.54', '2026-12.19': '2026-12.55',
} as const satisfies Partial<Record<PrivacyVersion, PrivacyVersion>>;
type GalleryBase = keyof typeof GALLERY_VERSIONS;
function galleryBase(version: string | null): GalleryBase | undefined {
  return (Object.keys(GALLERY_VERSIONS) as GalleryBase[]).find((base) => GALLERY_VERSIONS[base] === version);
}
// DEC-056: a API conhece e aceita o aviso novo antes de as telas entrarem no ar.
// Enquanto a interface antiga estiver publicada, o aviso vigente continua sendo o dela.
export const GALLERY_PRIVACY_VERSION: PrivacyVersion = GALLERY_VERSIONS[ATTACHMENT_PRIVACY_VERSION as GalleryBase];
export const PRIVACY_VERSION: PrivacyVersion = ATTACHMENT_PRIVACY_VERSION;

// Em dia = posição igual ou depois da atual e todas as áreas da atual cobertas. A segunda parte vale
// para as variações da síntese (DEC-158): a 2026-12.1 vem depois da 12.4 na lista, mas não cobre os
// vídeos; com a síntese desligada e os vídeos ligados, a faixa precisa pedir o aceite da 12.4.
export function privacyUpToDate(acceptedVersion: string | null): boolean {
  if (PRIVACY_VERSIONS.indexOf(acceptedVersion as PrivacyVersion) < PRIVACY_VERSIONS.indexOf(PRIVACY_VERSION)) {
    return false;
  }
  return (Object.keys(PRIVACY_AREAS) as PrivacyArea[]).every(
    (area) => !coversArea(PRIVACY_VERSION, area) || coversArea(acceptedVersion, area),
  );
}

// Qual versão gravar no aceite (DEC-105). O app manda a versão que mostrou; o servidor só grava a que
// a pessoa leu. Sem versão é um app de antes dessa regra (instalado e ainda não atualizado, ou nos
// minutos em que a API nova já está no ar e o front ainda não): grava a última versão que esses apps
// mostram, e não a atual, para ninguém aceitar sem ler um texto novo. A faixa continua até atualizar.
export const LEGACY_SHOWN_VERSION: PrivacyVersion = '2026-11.4';

// current: a versão que a conta já tem. O aceite de um app antigo nunca rebaixa um aceite mais novo
// (achado do revisor-seguranca): a pessoa que aceitou a atual noutro aparelho continua com ela.
export function versionToRecord(shownVersion: string | undefined, current: string | null = null): PrivacyVersion {
  const shown = shownVersion ?? LEGACY_SHOWN_VERSION;
  // A Vercel e o Railway publicam separadamente. Preserve o aceite mais novo e grave
  // apenas a versão enviada pelo app, inclusive quando o PWA ainda mostra a anterior.
  if (
    shownVersion === undefined ||
    shown === '2026-11.10' ||
    shown === MESSAGES_PRIVACY_VERSION ||
    shown === '2026-11.12' ||
    shown === '2026-11.13' ||
    shown === PRIVACY_VERSION ||
    shown === GALLERY_PRIVACY_VERSION ||
    shown === ATTACHMENT_PRIVACY_VERSION ||
    shown === PREVIOUS_PRIVACY_VERSION ||
    shown === BASE_PRIVACY_VERSION ||
    (shown === AI_JOURNEY_PRIVACY_VERSION && env.AI_JOURNEY_ENABLED === 'true') ||
    (shown === '2026-11.16' && env.HELP_ASSISTANT_ENABLED === 'true') ||
    (shown === ACTIVITY_VIDEOS_PRIVACY_VERSION &&
      (env.ACTIVITY_VIDEOS_ENABLED === 'true' || env.HELP_ASSISTANT_ENABLED === 'true')) ||
    (shown === ACTION_VIDEOS_PRIVACY_VERSION &&
      (env.ACTION_VIDEOS_ENABLED === 'true' ||
        env.ACTIVITY_VIDEOS_ENABLED === 'true' ||
        env.HELP_ASSISTANT_ENABLED === 'true'))
  ) {
    // Preserve as áreas efetivamente lidas em todas as variantes; não conceda uma flag ausente.
    if (galleryBase(current) || galleryBase(shown)) {
      const union = Object.values(GALLERY_VERSIONS).find((candidate) =>
        (Object.keys(PRIVACY_AREAS) as PrivacyArea[]).every((area) =>
          coversArea(candidate, area) === (coversArea(current, area) || coversArea(shown, area))));
      if (union) return union;
      throw new AppError(409, 'PRIVACY_VERSION_OUTDATED', 'O aviso de privacidade mudou. Atualize o app para ler a versão nova antes de aceitar.');
    }
    // Combina a cobertura de aceites anteriores com a variante que inclui anexos.
    const currentBase = attachmentBase(current);
    const shownBase = attachmentBase(shown);
    if (currentBase || shownBase) {
      const variants = (Object.keys(ATTACHMENT_VERSIONS) as AttachmentBase[]);
      const accepted = [currentBase ?? current, shownBase ?? shown];
      const base = variants.find((candidate) =>
        (Object.keys(PRIVACY_AREAS) as PrivacyArea[]).every((area) =>
          area === 'recordAttachments' || accepted.some((version) => coversArea(version, area)) === coversArea(candidate, area),
        ),
      );
      if (base) return ATTACHMENT_VERSIONS[base];
    }
    const joined = joinWithSynthesisVariant(current, shown);
    if (joined) return joined;
    const kept = PRIVACY_VERSIONS.indexOf(current as PrivacyVersion);
    const displayed = PRIVACY_VERSIONS.indexOf(shown as PrivacyVersion);
    return PRIVACY_VERSIONS[Math.max(kept, displayed)]!;
  }
  throw new AppError(
    409,
    'PRIVACY_VERSION_OUTDATED',
    'O aviso de privacidade mudou. Atualize o app para ler a versão nova antes de aceitar.',
  );
}

// Cada área de dado novo exige a versão do aviso que passou a citá-la (DEC-042). Assim, uma versão
// nova não bloqueia de novo o que a pessoa já tinha liberado: quem aceitou a 2026-10.2 segue no RPD
// e só precisa do novo aceite para os episódios de tensão.
export const PRIVACY_AREAS = {
  thoughtRecords: '2026-10.2',
  tensionEpisodes: '2026-10.3',
  // Agenda (DEC-045): hora das consultas, motivos de desmarcar e remarcar e pausas.
  appointmentSchedule: '2026-10.4',
  // Ação (DEC-051): as ações, as notas de expectativa, prazer e realização e as observações.
  actions: '2026-10.5',
  // Fotos da Ação (DEC-064): fazem parte do registro de saúde e podem mostrar outras pessoas.
  actionPhotos: '2026-10.6',
  actionVideos: ACTION_VIDEOS_PRIVACY_VERSION,
  // "Sobre mim" (DEC-081): o que o paciente conta sobre si, o que quer trabalhar e os hábitos.
  aboutMe: '2026-11',
  // Meus Planos (DEC-094): os planos de ação, as perguntas e cada registro com as respostas.
  plans: '2026-11.2',
  // Fotos das atividades (DEC-103): fazem parte do registro de saúde e podem mostrar outras pessoas.
  activityPhotos: '2026-11.5',
  activityVideos: ACTIVITY_VIDEOS_PRIVACY_VERSION,
  // Tarefas e respostas (DEC-106): conteúdo de saúde escrito pelo paciente.
  tasks: '2026-11.6',
  // Sono e humor (DEC-107): horários de deitar e acordar, notas do sono e do humor e a palavra do dia.
  sleepMood: '2026-11.7',
  // Remédio (DEC-107): só se tomou como combinado em cada dia, sem nome nem dose.
  medication: '2026-11.7',
  community: '2026-11.8',
  // Remédios e o que sinto (DEC-114): nome, dose e horário dos remédios, as mudanças com data e o que
  // o paciente sente, com a intensidade.
  medications: '2026-11.9',
  // "Lido" para o paciente (DEC-117): a data em que a profissional leu, se os dois ligarem.
  readReceipts: '2026-11.10',
  messages: MESSAGES_PRIVACY_VERSION,
  // Síntese com IA (DEC-152): os registros do período vão à OpenAI e a síntese fica guardada. Aceita
  // pelo paciente e pela psicóloga; o consentimento por vínculo é a camada extra.
  aiSynthesis: AI_SYNTHESIS_PRIVACY_VERSION,
  // Conversa entre profissional e equipe do Faísca (DEC-156).
  teamSupport: TEAM_SUPPORT_PRIVACY_VERSION,
  // Minha jornada com IA (DEC-173): leitura longitudinal sob demanda do próprio paciente, incluindo "Sobre mim".
  aiJourney: AI_JOURNEY_PRIVACY_VERSION,
  // Compartilhamento opcional de "Minha jornada com IA" com a psicóloga vinculada (DEC-174).
  aiJourneyShare: AI_JOURNEY_SHARE_PRIVACY_VERSION,
  recordAttachments: '2026-12.13',
  activityAttachmentMetadata: '2026-12.40',
} as const satisfies Record<string, PrivacyVersion>;

export type PrivacyArea = keyof typeof PRIVACY_AREAS;

// A versão aceita cobre a área? Versão desconhecida ou nenhuma (conta de antes do aviso) não cobre.
// Compara pela posição na lista, e não como texto: '2026-10.10' viria antes de '2026-10.9'.
// As variações da conversa com a equipe (2026-12.2 sem vídeos; 2026-12.3 só actionVideos) só
// liberam as áreas efetivamente exibidas em /privacidade naquela versão (revisor-regras).
// O mesmo vale para as variações da síntese (DEC-158): 2026-12.1 sem vídeos; 2026-12.5 só actionVideos.
// As variações da síntese em ordem de vídeos: nenhum, só os da Ação, também os das atividades (DEC-158).
const AI_SYNTHESIS_VARIANTS: readonly PrivacyVersion[] = [
  AI_SYNTHESIS_PRIVACY_VERSION,
  AI_SYNTHESIS_ACTION_VIDEOS_PRIVACY_VERSION,
  AI_SYNTHESIS_ACTIVITY_VIDEOS_PRIVACY_VERSION,
];
const TEAM_SUPPORT_BASES: readonly PrivacyVersion[] = [
  TEAM_SUPPORT_PRIVACY_VERSION,
  TEAM_SUPPORT_ACTION_VIDEOS_PRIVACY_VERSION,
  TEAM_SUPPORT_ACTIVITY_VIDEOS_PRIVACY_VERSION,
];

function videoLevel(version: string | null): 0 | 1 | 2 {
  if (coversArea(version, 'activityVideos')) return 2;
  return coversArea(version, 'actionVideos') ? 1 : 0;
}

// Quem tem uma variação da síntese e lê uma base da conversa com a equipe (ou outra variação) leu os
// dois textos: grava a variação que junta a síntese com os vídeos de qualquer um deles. Sem isso, o
// "mais novo da lista" manteria a 2026-12.1 depois do aceite da 12.4, e os vídeos não abririam nunca
// (revisor-regras). Fora desse caso, devolve null e vale a regra de sempre.
function joinWithSynthesisVariant(current: string | null, shown: string): PrivacyVersion | null {
  const keptVariant = AI_SYNTHESIS_VARIANTS.includes(current as PrivacyVersion);
  const shownVariant = AI_SYNTHESIS_VARIANTS.includes(shown as PrivacyVersion);
  const shownBase = TEAM_SUPPORT_BASES.includes(shown as PrivacyVersion);
  if (!keptVariant || (!shownVariant && !shownBase)) return null;
  return AI_SYNTHESIS_VARIANTS[Math.max(videoLevel(current), videoLevel(shown))]!;
}

export function coversArea(acceptedVersion: string | null, area: PrivacyArea): boolean {
  const gallery = galleryBase(acceptedVersion);
  if (area === 'activityAttachmentMetadata') return gallery !== undefined;
  if (gallery) return coversArea(gallery, area);
  const base = attachmentBase(acceptedVersion);
  if (area === 'recordAttachments') return base !== undefined;
  if (base) return coversArea(base, area);
  if (
    (acceptedVersion === TEAM_SUPPORT_PRIVACY_VERSION || acceptedVersion === AI_SYNTHESIS_PRIVACY_VERSION) &&
    (area === 'actionVideos' || area === 'activityVideos')
  ) {
    return false;
  }
  if (
    (acceptedVersion === TEAM_SUPPORT_ACTION_VIDEOS_PRIVACY_VERSION ||
      acceptedVersion === AI_SYNTHESIS_ACTION_VIDEOS_PRIVACY_VERSION) &&
    area === 'activityVideos'
  ) {
    return false;
  }
  const accepted = PRIVACY_VERSIONS.indexOf(acceptedVersion as PrivacyVersion);
  return accepted >= 0 && accepted >= PRIVACY_VERSIONS.indexOf(PRIVACY_AREAS[area]);
}

export function privacyAreas(
  acceptedVersion: string | null,
): Record<
  Exclude<PrivacyArea, 'actionVideos' | 'activityVideos' | 'aiSynthesis' | 'aiJourney' | 'aiJourneyShare' | 'recordAttachments' | 'activityAttachmentMetadata'>,
  boolean
> & {
  actionVideos?: boolean;
  activityVideos?: boolean;
  aiSynthesis?: boolean;
  aiJourney?: boolean;
  aiJourneyShare?: boolean;
  recordAttachments?: boolean;
  activityAttachmentMetadata?: boolean;
} {
  return {
    thoughtRecords: coversArea(acceptedVersion, 'thoughtRecords'),
    tensionEpisodes: coversArea(acceptedVersion, 'tensionEpisodes'),
    appointmentSchedule: coversArea(acceptedVersion, 'appointmentSchedule'),
    actions: coversArea(acceptedVersion, 'actions'),
    actionPhotos: coversArea(acceptedVersion, 'actionPhotos'),
    ...(env.ACTION_VIDEOS_ENABLED === 'true' && { actionVideos: coversArea(acceptedVersion, 'actionVideos') }),
    aboutMe: coversArea(acceptedVersion, 'aboutMe'),
    plans: coversArea(acceptedVersion, 'plans'),
    activityPhotos: coversArea(acceptedVersion, 'activityPhotos'),
    // A interface anterior não conhece a área. Só a inclua se a pessoa já aceitou o texto novo.
    ...(coversArea(acceptedVersion, 'activityAttachmentMetadata') && { activityAttachmentMetadata: true }),
    ...(env.ACTIVITY_VIDEOS_ENABLED === 'true' && { activityVideos: coversArea(acceptedVersion, 'activityVideos') }),
    tasks: coversArea(acceptedVersion, 'tasks'),
    sleepMood: coversArea(acceptedVersion, 'sleepMood'),
    medication: coversArea(acceptedVersion, 'medication'),
    community: coversArea(acceptedVersion, 'community'),
    medications: coversArea(acceptedVersion, 'medications'),
    readReceipts: coversArea(acceptedVersion, 'readReceipts'),
    messages: coversArea(acceptedVersion, 'messages'),
    teamSupport: coversArea(acceptedVersion, 'teamSupport'),
    ...(env.RECORD_ATTACHMENTS_ENABLED === 'true' && { recordAttachments: coversArea(acceptedVersion, 'recordAttachments') }),
    ...(env.AI_SYNTHESIS_ENABLED === 'true' && { aiSynthesis: coversArea(acceptedVersion, 'aiSynthesis') }),
    ...(env.AI_JOURNEY_ENABLED === 'true' && {
      aiJourney: coversArea(acceptedVersion, 'aiJourney'),
      aiJourneyShare: coversArea(acceptedVersion, 'aiJourneyShare'),
    }),
  };
}
