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
const externalLinkUrlSchema = z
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
  });

export const externalVideoUrlSchema = externalLinkUrlSchema.nullable();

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

export function linkKindChange(
  stored: { externalVideoUrl: string | null; externalLinkKind: ExternalLinkKind | null },
  input: { externalVideoUrl?: string | null; externalLinkKind?: ExternalLinkKind | null },
): { externalLinkKind?: ExternalLinkKind | null } {
  const finalUrl = input.externalVideoUrl === undefined ? stored.externalVideoUrl : input.externalVideoUrl;
  if (finalUrl === null) {
    if (input.externalLinkKind) throw linkKindWithoutLink();
    // Apagando o link, grava o tipo em null sempre, sem confiar no que foi lido: uma edição ao mesmo
    // tempo pode ter escolhido um tipo depois da leitura, e sobraria tipo sem link (CHECK, 500).
    return input.externalVideoUrl === null || stored.externalLinkKind !== null ? { externalLinkKind: null } : {};
  }
  return input.externalLinkKind === undefined ? {} : { externalLinkKind: input.externalLinkKind };
}

// Aviso de conteúdo sensível no link (DEC-181). A pessoa decide pôr o aviso; o motivo é opcional,
// curto e escrito por ela (dado de saúde: fica fora dos logs). Os dois só existem com um link, e o
// motivo só com o aviso. Os mesmos limites estão nos CHECKs do banco.
export const SENSITIVE_REASON_MAX = 100;
export const SENSITIVE_NEEDS_LINK_MESSAGE = 'Para pôr o aviso de conteúdo sensível, cole também o link.';
export const REASON_NEEDS_WARNING_MESSAGE = 'Para escrever o motivo, marque o aviso de conteúdo sensível.';

export const externalLinkSensitiveSchema = z.boolean({ error: 'Diga se o link tem aviso de conteúdo sensível.' });

// O motivo aparece para a profissional: tira caracteres invisíveis e de direção do texto (que
// podem embaralhar o cartão) e junta quebras de linha e espaços num espaço só. Em branco vira null:
// o aviso continua, só sem motivo.
export const externalLinkSensitiveReasonSchema = z
  .string()
  .transform((value) => value.replace(/\p{Cf}/gu, '').replace(/[\s\p{Cc}]+/gu, ' ').trim())
  .pipe(z.string().max(SENSITIVE_REASON_MAX, { error: `O motivo pode ter até ${SENSITIVE_REASON_MAX} caracteres.` }))
  .transform((value) => (value === '' ? null : value))
  .nullable();

type LinkDetailsInput = {
  externalVideoUrl?: string | null;
  externalLinkKind?: ExternalLinkKind | null;
  externalLinkSensitive?: boolean;
  externalLinkSensitiveReason?: string | null;
};

// Na criação: aviso só com link; motivo só com aviso.
export const SENSITIVE_NEEDS_LINK_REFINE = {
  check: (data: LinkDetailsInput) => !data.externalLinkSensitive || Boolean(data.externalVideoUrl),
  params: { error: SENSITIVE_NEEDS_LINK_MESSAGE, path: ['externalLinkSensitive'] },
};

export const REASON_NEEDS_WARNING_REFINE = {
  check: (data: LinkDetailsInput) => !data.externalLinkSensitiveReason || data.externalLinkSensitive === true,
  params: { error: REASON_NEEDS_WARNING_MESSAGE, path: ['externalLinkSensitiveReason'] },
};

export function sensitiveWithoutLink(): AppError {
  return new AppError(400, 'SENSITIVE_WITHOUT_LINK', SENSITIVE_NEEDS_LINK_MESSAGE);
}

export function reasonWithoutWarning(): AppError {
  return new AppError(400, 'SENSITIVE_REASON_WITHOUT_WARNING', REASON_NEEDS_WARNING_MESSAGE);
}

type StoredLinkDetails = {
  externalVideoUrl: string | null;
  externalLinkKind: ExternalLinkKind | null;
  externalLinkSensitive: boolean;
  externalLinkSensitiveReason: string | null;
};

type LinkDetailsData = {
  externalLinkKind?: ExternalLinkKind | null;
  externalLinkSensitive?: boolean;
  externalLinkSensitiveReason?: string | null;
};

// Na edição no formato de um link só: o link e o aviso que ficam decidem. Apagar o link apaga o
// tipo, o aviso e o motivo; tirar o aviso apaga o motivo. Devolve só o que muda.
export function linkDetailsChange(stored: StoredLinkDetails, input: LinkDetailsInput): { data: LinkDetailsData } {
  const data: LinkDetailsData = { ...linkKindChange(stored, input) };
  const finalUrl = input.externalVideoUrl === undefined ? stored.externalVideoUrl : input.externalVideoUrl;

  if (finalUrl === null) {
    if (input.externalLinkSensitive) throw sensitiveWithoutLink();
    if (input.externalLinkSensitiveReason) throw reasonWithoutWarning();
    if (input.externalVideoUrl === null || stored.externalLinkSensitive || stored.externalLinkSensitiveReason !== null) {
      data.externalLinkSensitive = false;
      data.externalLinkSensitiveReason = null;
    }
    return { data };
  }

  const finalSensitive = input.externalLinkSensitive ?? stored.externalLinkSensitive;
  if (input.externalLinkSensitiveReason && !finalSensitive) throw reasonWithoutWarning();
  if (input.externalLinkSensitive !== undefined) data.externalLinkSensitive = input.externalLinkSensitive;
  if (input.externalLinkSensitive === false && input.externalLinkSensitiveReason === undefined) {
    data.externalLinkSensitiveReason = null;
  }
  if (input.externalLinkSensitiveReason !== undefined) data.externalLinkSensitiveReason = input.externalLinkSensitiveReason;
  return { data };
}

// Até 3 links por registro (DEC-185), cada um com o próprio tipo (DEC-180) e aviso com motivo
// (DEC-181). A lista enviada substitui a guardada inteira, na ordem em que veio.
export const EXTERNAL_LINKS_MAX = 3;
export const DUPLICATE_LINK_MESSAGE = 'Esse link já está no registro.';
export const LINKS_AND_SINGLE_LINK_MESSAGE = 'Mande os links só na lista de links.';

export type ExternalLink = {
  url: string;
  kind: ExternalLinkKind | null;
  sensitive: boolean;
  sensitiveReason: string | null;
};

const externalLinkSchema = z
  .strictObject({
    url: externalLinkUrlSchema,
    kind: externalLinkKindSchema.optional(),
    sensitive: externalLinkSensitiveSchema.optional(),
    sensitiveReason: externalLinkSensitiveReasonSchema.optional(),
  })
  .refine((link) => !link.sensitiveReason || link.sensitive === true, {
    error: REASON_NEEDS_WARNING_MESSAGE,
    path: ['sensitiveReason'],
  })
  .transform(
    (link): ExternalLink => ({
      url: link.url,
      kind: link.kind ?? null,
      sensitive: link.sensitive ?? false,
      sensitiveReason: link.sensitive ? (link.sensitiveReason ?? null) : null,
    }),
  );

export const externalLinksSchema = z
  .array(externalLinkSchema)
  .max(EXTERNAL_LINKS_MAX, { error: `Cada registro pode ter até ${EXTERNAL_LINKS_MAX} links.` })
  .superRefine((links, ctx) => {
    // Compara já normalizado: o mesmo link com e sem parâmetros de rastreio conta como repetido.
    const seen = new Set<string>();
    links.forEach((link, index) => {
      if (seen.has(link.url)) ctx.addIssue({ code: 'custom', message: DUPLICATE_LINK_MESSAGE, path: [index, 'url'] });
      seen.add(link.url);
    });
  });

type SingleLinkInput = LinkDetailsInput & { externalLinks?: ExternalLink[] };

function hasSingleLinkInput(input: LinkDetailsInput): boolean {
  return (
    input.externalVideoUrl !== undefined ||
    input.externalLinkKind !== undefined ||
    input.externalLinkSensitive !== undefined ||
    input.externalLinkSensitiveReason !== undefined
  );
}

// A lista e o formato antigo de um link só não vêm juntos.
export const LINKS_OR_SINGLE_LINK_REFINE = {
  check: (data: SingleLinkInput) => data.externalLinks === undefined || !hasSingleLinkInput(data),
  params: { error: LINKS_AND_SINGLE_LINK_MESSAGE, path: ['externalLinks'] },
};

export function duplicateLink(): AppError {
  return new AppError(400, 'EXTERNAL_LINK_DUPLICATE', DUPLICATE_LINK_MESSAGE);
}

// Criação no formato antigo, de um link só (app ainda não atualizado): vira uma lista de um.
export function singleLinkToList(input: LinkDetailsInput): ExternalLink[] {
  if (!input.externalVideoUrl) return [];
  const sensitive = input.externalLinkSensitive ?? false;
  return [
    {
      url: input.externalVideoUrl,
      kind: input.externalLinkKind ?? null,
      sensitive,
      sensitiveReason: sensitive ? (input.externalLinkSensitiveReason ?? null) : null,
    },
  ];
}

// Edição no formato antigo: muda só o primeiro link, com as regras de antes, e mantém os outros.
// Apagar o primeiro sobe os outros uma posição. Devolve a lista inteira, ou undefined se o pedido
// não mexe em link.
export function applySingleLinkChange(current: ExternalLink[], input: LinkDetailsInput): ExternalLink[] | undefined {
  if (!hasSingleLinkInput(input)) return undefined;
  const first = current[0];
  const stored: StoredLinkDetails = {
    externalVideoUrl: first?.url ?? null,
    externalLinkKind: first?.kind ?? null,
    externalLinkSensitive: first?.sensitive ?? false,
    externalLinkSensitiveReason: first?.sensitiveReason ?? null,
  };
  const { data } = linkDetailsChange(stored, input);
  const url = input.externalVideoUrl === undefined ? stored.externalVideoUrl : input.externalVideoUrl;
  if (url === null) return current.slice(1);
  const next: ExternalLink = {
    url,
    kind: data.externalLinkKind === undefined ? stored.externalLinkKind : data.externalLinkKind,
    sensitive: data.externalLinkSensitive ?? stored.externalLinkSensitive,
    sensitiveReason:
      data.externalLinkSensitiveReason === undefined ? stored.externalLinkSensitiveReason : data.externalLinkSensitiveReason,
  };
  const rest = current.slice(1);
  // O primeiro link trocado por um que já está entre os outros.
  if (rest.some((link) => link.url === next.url)) throw duplicateLink();
  return [next, ...rest];
}
