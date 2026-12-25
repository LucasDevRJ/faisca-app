// Validação, normalização e montagem do player oficial de vídeos externos (DEC-176) e, desde a
// DEC-180 (#512), de link de qualquer site. Espelha as regras do backend
// (backend/src/lib/external-video.ts) sem fazer requisições externas.

export const EXTERNAL_VIDEO_URL_MAX = 500;

export const INVALID_EXTERNAL_LINK_MESSAGE = 'Use o link de um site, como https://exemplo.com.br.';

// 'site' é link de qualquer outro site (DEC-180): só abre fora do Faísca, nunca carrega aqui.
export type ExternalVideoProvider = 'instagram' | 'tiktok' | 'youtube' | 'vimeo' | 'site';

export type ExternalVideoInfo = {
  provider: ExternalVideoProvider;
  providerLabel: string;
  normalizedUrl: string;
  displayUrl: string;
  embedUrl: string | null;
  aspect: 'vertical' | 'horizontal';
  // Domínio inteiro, em punycode quando tem acento: é o que a pessoa vê antes de abrir (DEC-180).
  host: string;
};

// Tipo do link (DEC-180), escolhido pela pessoa e opcional.
export const EXTERNAL_LINK_KINDS = ['VIDEO', 'NOTICIA', 'POST', 'MUSICA', 'PODCAST', 'OUTRO'] as const;
export type ExternalLinkKind = (typeof EXTERNAL_LINK_KINDS)[number];
export const EXTERNAL_LINK_KIND_LABEL: Record<ExternalLinkKind, string> = {
  VIDEO: 'Vídeo',
  NOTICIA: 'Notícia',
  POST: 'Post',
  MUSICA: 'Música',
  PODCAST: 'Podcast',
  OUTRO: 'Outro',
};

const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com']);
const TIKTOK_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']);
const TIKTOK_SHORT_HOSTS = new Set(['vm.tiktok.com', 'vt.tiktok.com']);
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com']);

const INSTAGRAM_CODE = /^[A-Za-z0-9_-]{5,64}$/;
const TIKTOK_HANDLE = /^@[A-Za-z0-9._-]{1,64}$/;
const TIKTOK_ID = /^\d{6,30}$/;
const TIKTOK_SHORT_CODE = /^[A-Za-z0-9_-]{4,40}$/;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{5,20}$/;

function pathSegments(url: URL): string[] {
  return url.pathname.split('/').filter(Boolean);
}

export function parseExternalVideoUrl(raw: string): ExternalVideoInfo | null {
  const info = parseKnownVideo(raw);
  return info && { ...info, host: new URL(info.normalizedUrl).hostname };
}

function parseKnownVideo(raw: string): Omit<ExternalVideoInfo, 'host'> | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > EXTERNAL_VIDEO_URL_MAX * 2) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;

  const host = url.hostname.toLowerCase();
  const segments = pathSegments(url);

  if (INSTAGRAM_HOSTS.has(host)) {
    const kind = segments[0]?.toLowerCase();
    const code = segments[1];
    if ((kind === 'reel' || kind === 'reels' || kind === 'p') && code && INSTAGRAM_CODE.test(code)) {
      const canonicalKind = kind === 'p' ? 'p' : 'reel';
      const normalizedUrl = `https://www.instagram.com/${canonicalKind}/${code}/`;
      return {
        provider: 'instagram',
        providerLabel: 'Instagram',
        normalizedUrl,
        displayUrl: `instagram.com/${canonicalKind}/${code}`,
        embedUrl: `https://www.instagram.com/${canonicalKind}/${code}/embed/`,
        aspect: 'vertical',
      };
    }
    return null;
  }

  if (TIKTOK_HOSTS.has(host)) {
    if (
      segments.length >= 3 &&
      segments[0] &&
      TIKTOK_HANDLE.test(segments[0]) &&
      segments[1]?.toLowerCase() === 'video' &&
      segments[2] &&
      TIKTOK_ID.test(segments[2])
    ) {
      const normalizedUrl = `https://www.tiktok.com/${segments[0]}/video/${segments[2]}`;
      return {
        provider: 'tiktok',
        providerLabel: 'TikTok',
        normalizedUrl,
        displayUrl: `tiktok.com/${segments[0]}/video/${segments[2]}`,
        embedUrl: `https://www.tiktok.com/player/v1/${segments[2]}?autoplay=0`,
        aspect: 'vertical',
      };
    }
    if (segments[0]?.toLowerCase() === 't' && segments[1] && TIKTOK_SHORT_CODE.test(segments[1])) {
      const normalizedUrl = `https://www.tiktok.com/t/${segments[1]}/`;
      return {
        provider: 'tiktok',
        providerLabel: 'TikTok',
        normalizedUrl,
        displayUrl: `tiktok.com/t/${segments[1]}`,
        embedUrl: null,
        aspect: 'vertical',
      };
    }
    return null;
  }

  if (TIKTOK_SHORT_HOSTS.has(host)) {
    const code = segments[0];
    if (code && TIKTOK_SHORT_CODE.test(code)) {
      const normalizedUrl = `https://${host}/${code}/`;
      return {
        provider: 'tiktok',
        providerLabel: 'TikTok',
        normalizedUrl,
        displayUrl: `${host}/${code}`,
        embedUrl: null,
        aspect: 'vertical',
      };
    }
    return null;
  }

  if (YOUTUBE_HOSTS.has(host)) {
    if (segments[0]?.toLowerCase() === 'watch') {
      const id = url.searchParams.get('v');
      if (id && YOUTUBE_ID.test(id)) {
        return {
          provider: 'youtube',
          providerLabel: 'YouTube',
          normalizedUrl: `https://www.youtube.com/watch?v=${id}`,
          displayUrl: `youtube.com/watch?v=${id}`,
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
          aspect: 'horizontal',
        };
      }
      return null;
    }
    if (segments[0]?.toLowerCase() === 'shorts' && segments[1] && YOUTUBE_ID.test(segments[1])) {
      const id = segments[1];
      return {
        provider: 'youtube',
        providerLabel: 'YouTube',
        normalizedUrl: `https://www.youtube.com/shorts/${id}`,
        displayUrl: `youtube.com/shorts/${id}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
        aspect: 'vertical',
      };
    }
    return null;
  }

  if (host === 'youtu.be') {
    const id = segments[0];
    if (id && YOUTUBE_ID.test(id)) {
      return {
        provider: 'youtube',
        providerLabel: 'YouTube',
        normalizedUrl: `https://youtu.be/${id}`,
        displayUrl: `youtu.be/${id}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
        aspect: 'horizontal',
      };
    }
    return null;
  }

  if (VIMEO_HOSTS.has(host)) {
    const id = segments[0];
    if (id && VIMEO_ID.test(id)) {
      return {
        provider: 'vimeo',
        providerLabel: 'Vimeo',
        normalizedUrl: `https://vimeo.com/${id}`,
        displayUrl: `vimeo.com/${id}`,
        embedUrl: `https://player.vimeo.com/video/${id}?dnt=1`,
        aspect: 'horizontal',
      };
    }
    return null;
  }

  return null;
}

// Link de qualquer site (DEC-180), com as mesmas regras do backend: força https, tira credenciais,
// porta, fragmento e rastreio; recusa IP, rede local, domínios reservados e redirecionadores.
const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid', 'ttclid', 'li_fat_id',
  'mc_cid', 'mc_eid', 'igsh', 'igshid', 'si', '_t', '_hsenc', '_hsmi', 'mkt_tok', 'ref_src', 'ref_url',
]);
const HOST_LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const TOP_LEVEL = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
const LOCAL_TOP_LEVELS = new Set([
  'localhost', 'local', 'internal', 'invalid', 'test', 'example', 'arpa', 'lan', 'home', 'corp', 'intranet',
]);
const REDIRECT_HOSTS = new Set([
  'l.instagram.com', 'l.facebook.com', 'lm.facebook.com', 'l.messenger.com', 'l.threads.net', 'out.reddit.com',
]);
const GOOGLE_HOST = /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/;
const FACEBOOK_HOSTS = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com']);

function isKnownRedirect(host: string, path: string): boolean {
  const lowerPath = path.toLowerCase();
  return (
    REDIRECT_HOSTS.has(host) ||
    (YOUTUBE_HOSTS.has(host) && (lowerPath === '/redirect' || lowerPath === '/attribution_link')) ||
    (GOOGLE_HOST.test(host) && lowerPath === '/url') ||
    (FACEBOOK_HOSTS.has(host) && lowerPath === '/l.php')
  );
}

function isTrackingParam(rawKey: string): boolean {
  let key = rawKey;
  try {
    key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
  } catch {
    // Chave com % solto: compara do jeito que veio.
  }
  key = key.toLowerCase();
  return TRACKING_PARAMS.has(key) || key.startsWith('utm_');
}

function parseSiteLink(raw: string): ExternalVideoInfo | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > EXTERNAL_VIDEO_URL_MAX * 2) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;

  const host = url.hostname;
  const labels = host.split('.');
  const topLevel = labels.at(-1) ?? '';
  if (labels.length < 2 || !labels.every((label) => HOST_LABEL.test(label))) return null;
  if (!TOP_LEVEL.test(topLevel) || LOCAL_TOP_LEVELS.has(topLevel)) return null;
  if (isKnownRedirect(host, url.pathname)) return null;

  const query = url.search
    .slice(1)
    .split('&')
    .filter((part) => part !== '' && !isTrackingParam(part.split('=')[0] ?? ''))
    .join('&');
  const normalizedUrl = `https://${host}${url.pathname}${query ? `?${query}` : ''}`;
  if (normalizedUrl.length > EXTERNAL_VIDEO_URL_MAX) return null;
  const path = url.pathname === '/' ? '' : url.pathname;
  return {
    provider: 'site',
    providerLabel: host,
    normalizedUrl,
    displayUrl: `${host}${path}${query ? '?…' : ''}`,
    embedUrl: null,
    aspect: 'horizontal',
    host,
  };
}

// Vídeo de plataforma conhecida primeiro (DEC-176); senão, link de qualquer site (DEC-180).
export function parseExternalLink(raw: string): ExternalVideoInfo | null {
  return parseExternalVideoUrl(raw) ?? parseSiteLink(raw);
}

const URL_IN_TEXT = /https?:\/\/[^\s<>()]+/gi;

// Extrai o primeiro link aceito vindo do Web Share Target (url, text ou title): vídeo conhecido
// ou qualquer site (DEC-180). Apps no Android costumam enviar o link misturado com texto em `text`.
// Folga sobre o limite de 500 do link guardado, para a pontuação colada no fim do texto.
const MAX_SHARED_MATCH = 1000;

export function extractSharedLink(params: {
  url?: string | null;
  text?: string | null;
  title?: string | null;
}): ExternalVideoInfo | null {
  const candidates = [params.url, params.text, params.title];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const direct = parseExternalLink(candidate);
    if (direct) return direct;
    const matches = candidate.match(URL_IN_TEXT) ?? [];
    for (const rawMatch of matches) {
      // Link grande demais nunca é aceito; pular antes evita trabalho à toa com texto montado.
      if (rawMatch.length > MAX_SHARED_MATCH) continue;
      let cleaned = rawMatch;
      while (/[.,;!?)]$/.test(cleaned)) cleaned = cleaned.slice(0, -1);
      const parsed = parseExternalLink(cleaned);
      if (parsed) return parsed;
    }
  }
  return null;
}

// Aviso de conteúdo sensível no link (DEC-181): o motivo é opcional, curto e escrito pela pessoa.
// As sugestões só preenchem o campo; dá para escrever outro. Mesmo limite da API.
export const SENSITIVE_REASON_MAX = 100;
export const SENSITIVE_REASON_SUGGESTIONS = ['Violência', 'Morte ou luto', 'Autolesão', 'Comida e corpo', 'Cena forte'] as const;

// Mesma limpeza da API: sem caracteres invisíveis e de direção, quebras de linha viram espaço.
// Assim o contador e o limite do front batem com o que a API guarda.
export function normalizeSensitiveReason(value: string): string {
  return value.replace(/\p{Cf}/gu, '').replace(/[\s\p{Cc}]+/gu, ' ').trim();
}

// Até 3 links por registro (DEC-185), cada um com tipo e aviso próprios. Mesmos limites da API.
export const EXTERNAL_LINKS_MAX = 3;
export const DUPLICATE_LINK_MESSAGE = 'Esse link já está no registro.';

export type ExternalLink = {
  url: string;
  kind: ExternalLinkKind | null;
  sensitive: boolean;
  sensitiveReason: string | null;
};

// O que a API devolve de um registro: a lista e, até a limpeza, os campos de um link só (o primeiro).
type RecordWithLinks = {
  externalLinks?: ExternalLink[];
  externalVideoUrl?: string | null;
  externalLinkKind?: ExternalLinkKind | null;
  externalLinkSensitive?: boolean;
  externalLinkSensitiveReason?: string | null;
};

// Os links do registro, na ordem da pessoa. Sem a lista (resposta de antes da DEC-185), o link só.
export function recordLinksOf(record: RecordWithLinks): ExternalLink[] {
  if (record.externalLinks) return record.externalLinks;
  if (!record.externalVideoUrl) return [];
  return [
    {
      url: record.externalVideoUrl,
      kind: record.externalLinkKind ?? null,
      sensitive: record.externalLinkSensitive ?? false,
      sensitiveReason: record.externalLinkSensitiveReason ?? null,
    },
  ];
}

// "3 links · 1 com aviso": quantos são e quantos estão escondidos, antes de abrir algum.
export function linksSummary(links: ExternalLink[]): string {
  const warned = links.filter((link) => link.sensitive).length;
  const total = `${links.length} ${links.length === 1 ? 'link' : 'links'}`;
  return warned > 0 ? `${total} · ${warned} com aviso` : total;
}

// Um link no formulário. O id só serve para o React manter cada bloco no lugar ao mudar a ordem.
export type LinkDraft = {
  id: string;
  url: string;
  kind: ExternalLinkKind | null;
  sensitive: boolean;
  reason: string;
};

let draftSequence = 0;

export function newLinkDraft(link?: Partial<ExternalLink>): LinkDraft {
  draftSequence += 1;
  return {
    id: `link-${draftSequence}`,
    url: link?.url ?? '',
    kind: link?.kind ?? null,
    sensitive: link?.sensitive ?? false,
    reason: link?.sensitiveReason ?? '',
  };
}

// Os links do formulário. Sempre ao menos um bloco, vazio quando não há link.
export function linkDraftsFrom(links: ExternalLink[]): LinkDraft[] {
  return links.length > 0 ? links.map((link) => newLinkDraft(link)) : [newLinkDraft()];
}

// Confere cada link como a API: link válido, motivo no limite e sem repetir no mesmo registro.
// As chaves seguem os erros da API (externalLinks.1.url), para os dois aparecerem no mesmo lugar.
export function linkDraftErrors(drafts: LinkDraft[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  drafts.forEach((draft, index) => {
    const trimmed = draft.url.trim();
    if (!trimmed) return;
    const parsed = parseExternalLink(trimmed);
    if (!parsed) {
      errors[`externalLinks.${index}.url`] = INVALID_EXTERNAL_LINK_MESSAGE;
      return;
    }
    if (seen.has(parsed.normalizedUrl)) errors[`externalLinks.${index}.url`] = DUPLICATE_LINK_MESSAGE;
    seen.add(parsed.normalizedUrl);
    if (draft.sensitive && normalizeSensitiveReason(draft.reason).length > SENSITIVE_REASON_MAX) {
      errors[`externalLinks.${index}.sensitiveReason`] = `O motivo pode ter até ${SENSITIVE_REASON_MAX} caracteres.`;
    }
  });
  return errors;
}

// O que vai para a API: só os blocos com link, na ordem da tela. Sem link, o tipo e o aviso saem.
export function linksFromDrafts(drafts: LinkDraft[]): ExternalLink[] {
  return drafts.flatMap((draft) => {
    const parsed = draft.url.trim() ? parseExternalLink(draft.url.trim()) : null;
    if (!parsed) return [];
    return [
      {
        url: parsed.normalizedUrl,
        kind: draft.kind,
        sensitive: draft.sensitive,
        sensitiveReason: draft.sensitive ? normalizeSensitiveReason(draft.reason) || null : null,
      },
    ];
  });
}

// Tira os blocos vazios ao salvar, para a posição na tela ser a mesma da lista enviada: assim um
// erro da API em externalLinks.N aparece no link certo. Sempre sobra um bloco.
export function compactLinkDrafts(drafts: LinkDraft[]): LinkDraft[] {
  const filled = drafts.filter((draft) => draft.url.trim());
  if (filled.length === drafts.length) return drafts;
  return filled.length > 0 ? filled : [drafts[0] ?? newLinkDraft()];
}

// O que a pessoa preencheu nos links, inclusive um endereço ainda incompleto, sem os blocos vazios.
// Serve para saber se o formulário mudou (DEC-190).
export function filledLinkDrafts(drafts: LinkDraft[]) {
  return drafts.filter((draft) => draft.url.trim()).map(({ url, kind, sensitive, reason }) => ({ url, kind, sensitive, reason }));
}
