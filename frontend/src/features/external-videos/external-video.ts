// Validação, normalização e montagem do player oficial de vídeos externos (DEC-176).
// Espelha as regras do backend (backend/src/lib/external-video.ts) sem fazer requisições externas.

export const EXTERNAL_VIDEO_URL_MAX = 500;

export const INVALID_EXTERNAL_VIDEO_MESSAGE =
  'Use um link válido de Instagram Reels, TikTok, YouTube ou Vimeo.';

export type ExternalVideoProvider = 'instagram' | 'tiktok' | 'youtube' | 'vimeo';

export type ExternalVideoInfo = {
  provider: ExternalVideoProvider;
  providerLabel: string;
  normalizedUrl: string;
  displayUrl: string;
  embedUrl: string | null;
  aspect: 'vertical' | 'horizontal';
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

const URL_IN_TEXT = /https?:\/\/[^\s<>()]+/gi;

// Extrai o primeiro link de vídeo aceito vindo do Web Share Target (url, text ou title).
// Apps como Instagram e TikTok no Android costumam enviar o link misturado com texto em `text`.
export function extractSharedVideoUrl(params: {
  url?: string | null;
  text?: string | null;
  title?: string | null;
}): ExternalVideoInfo | null {
  const candidates = [params.url, params.text, params.title];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const direct = parseExternalVideoUrl(candidate);
    if (direct) return direct;
    const matches = candidate.match(URL_IN_TEXT) ?? [];
    for (const rawMatch of matches) {
      const cleaned = rawMatch.replace(/[.,;!?)]+$/, '');
      const parsed = parseExternalVideoUrl(cleaned);
      if (parsed) return parsed;
    }
  }
  return null;
}
