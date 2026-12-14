import { z } from 'zod';

// Limite da URL normalizada guardada no banco (CHECK + Zod, DEC-176).
export const EXTERNAL_VIDEO_URL_MAX = 500;

export const INVALID_EXTERNAL_VIDEO_MESSAGE =
  'Use um link válido de Instagram Reels, TikTok, YouTube ou Vimeo.';

export type ExternalVideoProvider = 'instagram' | 'tiktok' | 'youtube' | 'vimeo';

export type ParsedExternalVideo = {
  provider: ExternalVideoProvider;
  normalizedUrl: string;
  embeddable: boolean;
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

// Valida e normaliza a URL sem fazer nenhuma requisição externa (evita SSRF e rastreio).
// Remove parâmetros de rastreio (utm_*, igsh, si, _t, etc.) e força HTTPS.
export function parseExternalVideoUrl(raw: string): ParsedExternalVideo | null {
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

  // Instagram Reels e publicações (/reel/<id>, /reels/<id>, /p/<id>)
  if (INSTAGRAM_HOSTS.has(host)) {
    const kind = segments[0]?.toLowerCase();
    const code = segments[1];
    if ((kind === 'reel' || kind === 'reels' || kind === 'p') && code && INSTAGRAM_CODE.test(code)) {
      const canonicalKind = kind === 'p' ? 'p' : 'reel';
      const normalizedUrl = `https://www.instagram.com/${canonicalKind}/${code}/`;
      return { provider: 'instagram', normalizedUrl, embeddable: true };
    }
    return null;
  }

  // TikTok completo (/@usuario/video/<id>) ou link curto (/t/<codigo>)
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
      return { provider: 'tiktok', normalizedUrl, embeddable: true };
    }
    if (segments[0]?.toLowerCase() === 't' && segments[1] && TIKTOK_SHORT_CODE.test(segments[1])) {
      const normalizedUrl = `https://www.tiktok.com/t/${segments[1]}/`;
      return { provider: 'tiktok', normalizedUrl, embeddable: false };
    }
    return null;
  }

  // TikTok link curto (vm.tiktok.com/<codigo>, vt.tiktok.com/<codigo>)
  if (TIKTOK_SHORT_HOSTS.has(host)) {
    const code = segments[0];
    if (code && TIKTOK_SHORT_CODE.test(code)) {
      const normalizedUrl = `https://${host}/${code}/`;
      return { provider: 'tiktok', normalizedUrl, embeddable: false };
    }
    return null;
  }

  // YouTube (watch?v=, shorts/, youtu.be/)
  if (YOUTUBE_HOSTS.has(host)) {
    if (segments[0]?.toLowerCase() === 'watch') {
      const id = url.searchParams.get('v');
      if (id && YOUTUBE_ID.test(id)) {
        return { provider: 'youtube', normalizedUrl: `https://www.youtube.com/watch?v=${id}`, embeddable: true };
      }
      return null;
    }
    if (segments[0]?.toLowerCase() === 'shorts' && segments[1] && YOUTUBE_ID.test(segments[1])) {
      return { provider: 'youtube', normalizedUrl: `https://www.youtube.com/shorts/${segments[1]}`, embeddable: true };
    }
    return null;
  }

  if (host === 'youtu.be') {
    const id = segments[0];
    if (id && YOUTUBE_ID.test(id)) {
      return { provider: 'youtube', normalizedUrl: `https://youtu.be/${id}`, embeddable: true };
    }
    return null;
  }

  // Vimeo (vimeo.com/<id>)
  if (VIMEO_HOSTS.has(host)) {
    const id = segments[0];
    if (id && VIMEO_ID.test(id)) {
      return { provider: 'vimeo', normalizedUrl: `https://vimeo.com/${id}`, embeddable: true };
    }
    return null;
  }

  return null;
}

// Schema Zod reutilizado por ThoughtRecord e TensionEpisode.
// Aceita null (apagar link na edição) ou URL válida, devolvendo a versão normalizada.
export const externalVideoUrlSchema = z
  .string()
  .trim()
  .min(1, { error: INVALID_EXTERNAL_VIDEO_MESSAGE })
  .transform((value, ctx) => {
    const parsed = parseExternalVideoUrl(value);
    if (!parsed || parsed.normalizedUrl.length > EXTERNAL_VIDEO_URL_MAX) {
      ctx.addIssue({ code: 'custom', message: INVALID_EXTERNAL_VIDEO_MESSAGE });
      return z.NEVER;
    }
    return parsed.normalizedUrl;
  })
  .nullable();
