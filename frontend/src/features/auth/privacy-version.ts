// A versão do aviso de privacidade que este app mostra em /privacidade (DEC-105). Vai junto em cada
// aceite e no cadastro: o servidor só grava a versão que a pessoa leu. Muda junto com o texto de
// pages/privacy-page.tsx e com o PRIVACY_VERSION do backend (src/modules/auth/privacy.ts).
// Versão 2026-12.2 (DEC-156): conversa com a equipe; 2026-12.3/.4 incluem vídeos/ajuda quando ativos.
// Com a síntese com IA (DEC-158), uma variação sobre cada base: 12.1 (sobre a 12.2), 12.5 (sobre a
// 12.3) e 12.6 (sobre a 12.4).
const ACTIVITY_VIDEOS_SHOWN =
  import.meta.env.VITE_HELP_ASSISTANT_ENABLED === 'true' || import.meta.env.VITE_ACTIVITY_VIDEOS_ENABLED === 'true';
const ACTION_VIDEOS_SHOWN = ACTIVITY_VIDEOS_SHOWN || import.meta.env.VITE_ACTION_VIDEOS_ENABLED === 'true';
export const AI_SYNTHESIS_SHOWN = import.meta.env.VITE_AI_SYNTHESIS_ENABLED === 'true';
export const AI_JOURNEY_SHOWN = import.meta.env.VITE_AI_JOURNEY_ENABLED === 'true';

const BASE_PRIVACY_VERSION = AI_JOURNEY_SHOWN
  ? '2026-12.10'
  : AI_SYNTHESIS_SHOWN
    ? ACTIVITY_VIDEOS_SHOWN
      ? '2026-12.6'
      : ACTION_VIDEOS_SHOWN
        ? '2026-12.5'
        : '2026-12.1'
    : ACTIVITY_VIDEOS_SHOWN
      ? '2026-12.4'
      : ACTION_VIDEOS_SHOWN
        ? '2026-12.3'
        : '2026-12.2';

export const RECORD_ATTACHMENTS_ENABLED = import.meta.env.VITE_RECORD_ATTACHMENTS_ENABLED === 'true';
const ATTACHMENT_VERSIONS = {
  '2026-12.2': '2026-12.13', '2026-12.3': '2026-12.14', '2026-12.4': '2026-12.15',
  '2026-12.1': '2026-12.16', '2026-12.5': '2026-12.17', '2026-12.6': '2026-12.18',
  '2026-12.10': '2026-12.19',
} as const;
const ATTACHMENT_PRIVACY_VERSION = RECORD_ATTACHMENTS_ENABLED
  ? ATTACHMENT_VERSIONS[BASE_PRIVACY_VERSION]
  : BASE_PRIVACY_VERSION;
const GALLERY_VERSIONS = {
  '2026-12.2': '2026-12.40', '2026-12.3': '2026-12.41', '2026-12.4': '2026-12.42',
  '2026-12.1': '2026-12.43', '2026-12.5': '2026-12.44', '2026-12.6': '2026-12.45',
  '2026-12.10': '2026-12.47', '2026-12.13': '2026-12.48', '2026-12.14': '2026-12.49',
  '2026-12.15': '2026-12.50', '2026-12.16': '2026-12.51', '2026-12.17': '2026-12.52',
  '2026-12.18': '2026-12.53', '2026-12.19': '2026-12.55',
} as const;
export const SHOWN_PRIVACY_VERSION = GALLERY_VERSIONS[ATTACHMENT_PRIVACY_VERSION];

// O que mudou em cada versão que este app pode mostrar (#351, DEC-207): a data aparece em /privacidade
// e, com o resumo, na faixa de quem ainda não aceitou. O resumo diz só o que o texto daquela versão diz.
// Versão nova sem uma entrada aqui não passa no typecheck: foi assim que a faixa ficou com um texto antigo.
type PrivacyChange = { date: string; summary: string };
const ACTIVITY_GALLERY: PrivacyChange = {
  date: '30 de dezembro de 2026',
  summary: 'fotos e GIFs das atividades podem ter legenda e aviso de conteúdo sensível.',
};
const RECORDS_GALLERY: PrivacyChange = {
  date: '30 de dezembro de 2026',
  summary:
    'fotos e GIFs das atividades podem ter legenda e aviso de conteúdo sensível, e Pensamentos e Tensão aceitam até dez imagens ou GIFs por registro.',
};
const PRIVACY_CHANGES: Record<typeof SHOWN_PRIVACY_VERSION, PrivacyChange> = {
  // Sem imagens e GIFs em Pensamentos e Tensão.
  '2026-12.40': ACTIVITY_GALLERY, '2026-12.41': ACTIVITY_GALLERY, '2026-12.42': ACTIVITY_GALLERY,
  '2026-12.43': ACTIVITY_GALLERY, '2026-12.44': ACTIVITY_GALLERY, '2026-12.45': ACTIVITY_GALLERY,
  '2026-12.47': ACTIVITY_GALLERY,
  // Com imagens e GIFs em Pensamentos e Tensão.
  '2026-12.48': RECORDS_GALLERY, '2026-12.49': RECORDS_GALLERY, '2026-12.50': RECORDS_GALLERY,
  '2026-12.51': RECORDS_GALLERY, '2026-12.52': RECORDS_GALLERY, '2026-12.53': RECORDS_GALLERY,
  '2026-12.55': RECORDS_GALLERY,
};
export const PRIVACY_CHANGE: PrivacyChange = PRIVACY_CHANGES[SHOWN_PRIVACY_VERSION];
