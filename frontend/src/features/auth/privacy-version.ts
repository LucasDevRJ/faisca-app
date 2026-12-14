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

export const SHOWN_PRIVACY_VERSION = AI_JOURNEY_SHOWN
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
