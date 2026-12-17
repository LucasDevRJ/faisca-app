import { z } from 'zod';
import { AppError } from '../errors/app-error.js';

// Limite da URL normalizada guardada no banco (CHECK + Zod, DEC-176).
export const EXTERNAL_VIDEO_URL_MAX = 500;

// Desde a DEC-180 (#512) o campo aceita link de qualquer site, não só de vídeo.
export const INVALID_EXTERNAL_LINK_MESSAGE = 'Use o link de um site, como https://exemplo.com.br.';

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

// Parâmetros de rastreio removidos de qualquer link (DEC-180). A chave é comparada sem caixa.
const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid', 'ttclid', 'li_fat_id',
  'mc_cid', 'mc_eid', 'igsh', 'igshid', 'si', '_t', '_hsenc', '_hsmi', 'mkt_tok', 'ref_src', 'ref_url',
]);
const TRACKING_PREFIXES = ['utm_'];
// Nome de site comum: rótulos de letras, números e hífen; o último é um domínio de topo de letras
// (ou IDN em punycode). IP, "localhost" e nomes de rede local não passam.
const HOST_LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const TOP_LEVEL = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
// test, example, invalid e localhost são reservados (RFC 2606) e nunca são sites de verdade.
const LOCAL_TOP_LEVELS = new Set([
  'localhost', 'local', 'internal', 'invalid', 'test', 'example', 'arpa', 'lan', 'home', 'corp', 'intranet',
]);

// Redirecionadores conhecidos (DEC-180): mostrariam um domínio confiável no cartão e levariam a
// outro site. Encurtadores em geral continuam passando (limite da DEC-180).
const REDIRECT_HOSTS = new Set([
  'l.instagram.com', 'l.facebook.com', 'lm.facebook.com', 'l.messenger.com', 'l.threads.net', 'out.reddit.com',
]);
const GOOGLE_HOST = /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/;

function isKnownRedirect(host: string, path: string): boolean {
  const lowerPath = path.toLowerCase();
  if (REDIRECT_HOSTS.has(host)) return true;
  if (YOUTUBE_HOSTS.has(host) && (lowerPath === '/redirect' || lowerPath === '/attribution_link')) return true;
  if (GOOGLE_HOST.test(host) && lowerPath === '/url') return true;
  if ((host === 'www.facebook.com' || host === 'm.facebook.com' || host === 'facebook.com') && lowerPath === '/l.php') {
    return true;
  }
  return false;
}

function isTrackingParam(rawKey: string): boolean {
  let key = rawKey;
  try {
    key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
  } catch {
    // Chave com % solto: compara do jeito que veio.
  }
  key = key.toLowerCase();
  return TRACKING_PARAMS.has(key) || TRACKING_PREFIXES.some((prefix) => key.startsWith(prefix));
}

// Link de qualquer site (DEC-180): só valida e normaliza o texto, sem nenhuma requisição (sem SSRF).
// Força HTTPS, tira credenciais, porta, fragmento e parâmetros de rastreio; o resto da busca fica
// como veio, sem recodificar.
export function parseExternalLinkUrl(raw: string): string | null {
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

  const labels = url.hostname.split('.');
  const topLevel = labels.at(-1) ?? '';
  if (labels.length < 2 || !labels.every((label) => HOST_LABEL.test(label))) return null;
  if (!TOP_LEVEL.test(topLevel) || LOCAL_TOP_LEVELS.has(topLevel)) return null;
  if (isKnownRedirect(url.hostname, url.pathname)) return null;

  const query = url.search
    .slice(1)
    .split('&')
    .filter((part) => part !== '' && !isTrackingParam(part.split('=')[0] ?? ''))
    .join('&');
  return `https://${url.hostname}${url.pathname}${query ? `?${query}` : ''}`;
}

// Vídeo de plataforma conhecida fica no formato da DEC-176; qualquer outro site, no da DEC-180.
export function normalizeExternalLink(raw: string): string | null {
  return parseExternalVideoUrl(raw)?.normalizedUrl ?? parseExternalLinkUrl(raw);
}

// Schema Zod reutilizado por ThoughtRecord e TensionEpisode. O nome continua "Video" para não mudar
// a coluna nem o contrato da API (DEC-180).
// Aceita null (apagar link na edição) ou URL válida, devolvendo a versão normalizada.
export const externalVideoUrlSchema = z
  .string()
  .trim()
  .min(1, { error: INVALID_EXTERNAL_LINK_MESSAGE })
  .transform((value, ctx) => {
    const normalized = normalizeExternalLink(value);
    if (!normalized || normalized.length > EXTERNAL_VIDEO_URL_MAX) {
      ctx.addIssue({ code: 'custom', message: INVALID_EXTERNAL_LINK_MESSAGE });
      return z.NEVER;
    }
    return normalized;
  })
  .nullable();

// Tipo do link (DEC-180), escolhido pela pessoa e opcional. Só existe junto com um link.
export const EXTERNAL_LINK_KINDS = ['VIDEO', 'NOTICIA', 'POST', 'MUSICA', 'PODCAST', 'OUTRO'] as const;
export type ExternalLinkKind = (typeof EXTERNAL_LINK_KINDS)[number];
export const LINK_KIND_NEEDS_LINK_MESSAGE = 'Para escolher o tipo, cole também o link.';

export const externalLinkKindSchema = z
  .enum(EXTERNAL_LINK_KINDS, { error: 'Escolha um tipo de link da lista.' })
  .nullable();

// Na criação: o tipo só vale com o link.
export const LINK_KIND_REFINE = {
  check: (data: { externalVideoUrl?: string | null; externalLinkKind?: ExternalLinkKind | null }) =>
    !data.externalLinkKind || Boolean(data.externalVideoUrl),
  params: { error: LINK_KIND_NEEDS_LINK_MESSAGE, path: ['externalLinkKind'] },
};

// Na edição: o link que fica decide. Apagar o link apaga o tipo; mandar só o tipo exige um link
// já guardado. Devolve só o que precisa mudar no banco.
export function linkKindWithoutLink(): AppError {
  return new AppError(400, 'LINK_KIND_WITHOUT_LINK', LINK_KIND_NEEDS_LINK_MESSAGE);
}

// O tipo novo depende do link que já estava guardado: a gravação confere que ele continua lá, para
// uma edição ao mesmo tempo que apaga o link não esbarrar no CHECK (500).
export function kindNeedsStoredLink(
  change: { externalLinkKind?: ExternalLinkKind | null },
  input: { externalVideoUrl?: string | null },
): boolean {
  return Boolean(change.externalLinkKind) && input.externalVideoUrl === undefined;
}

export function linkKindChange(
  stored: { externalVideoUrl: string | null; externalLinkKind: ExternalLinkKind | null },
  input: { externalVideoUrl?: string | null; externalLinkKind?: ExternalLinkKind | null },
): { externalLinkKind?: ExternalLinkKind | null } {
  const finalUrl = input.externalVideoUrl === undefined ? stored.externalVideoUrl : input.externalVideoUrl;
  if (finalUrl === null) {
    if (input.externalLinkKind) throw linkKindWithoutLink();
    return stored.externalLinkKind === null ? {} : { externalLinkKind: null };
  }
  return input.externalLinkKind === undefined ? {} : { externalLinkKind: input.externalLinkKind };
}
