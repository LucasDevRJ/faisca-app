import { describe, expect, it } from 'vitest';
import {
  applySingleLinkChange,
  externalLinkSensitiveReasonSchema,
  externalLinksSchema,
  externalVideoUrlSchema,
  linkDetailsChange,
  linkKindChange,
  singleLinkToList,
  type ExternalLink,
  parseExternalLinkUrl,
  parseExternalVideoUrl,
} from './external-video.js';

describe('parseExternalVideoUrl', () => {
  it('aceita e normaliza Instagram Reels e publicações removendo rastreio', () => {
    expect(parseExternalVideoUrl('https://www.instagram.com/reel/C8xExemplo123/?igsh=abc&utm_source=ig_web')).toEqual({
      provider: 'instagram',
      normalizedUrl: 'https://www.instagram.com/reel/C8xExemplo123/',
      embeddable: true,
    });
    expect(parseExternalVideoUrl('http://m.instagram.com/reels/C8xExemplo123/')).toEqual({
      provider: 'instagram',
      normalizedUrl: 'https://www.instagram.com/reel/C8xExemplo123/',
      embeddable: true,
    });
    expect(parseExternalVideoUrl('https://instagram.com/p/AbCdEf12345/?utm_medium=copy_link')).toEqual({
      provider: 'instagram',
      normalizedUrl: 'https://www.instagram.com/p/AbCdEf12345/',
      embeddable: true,
    });
  });

  it('aceita TikTok completo (incorporável) e links curtos (somente abertura externa)', () => {
    expect(
      parseExternalVideoUrl('https://www.tiktok.com/@perfil.ficticio/video/7390123456789012345?is_from_webapp=1&_t=abc'),
    ).toEqual({
      provider: 'tiktok',
      normalizedUrl: 'https://www.tiktok.com/@perfil.ficticio/video/7390123456789012345',
      embeddable: true,
    });
    expect(parseExternalVideoUrl('https://vm.tiktok.com/ZMExemplo12/?_t=123')).toEqual({
      provider: 'tiktok',
      normalizedUrl: 'https://vm.tiktok.com/ZMExemplo12/',
      embeddable: false,
    });
    expect(parseExternalVideoUrl('https://www.tiktok.com/t/ZTExemplo99/')).toEqual({
      provider: 'tiktok',
      normalizedUrl: 'https://www.tiktok.com/t/ZTExemplo99/',
      embeddable: false,
    });
  });

  it('aceita YouTube (watch, shorts, youtu.be) e Vimeo removendo parâmetros extras', () => {
    expect(parseExternalVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=rastreio&t=30')).toEqual({
      provider: 'youtube',
      normalizedUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      embeddable: true,
    });
    expect(parseExternalVideoUrl('https://youtu.be/dQw4w9WgXcQ?si=xyz')).toEqual({
      provider: 'youtube',
      normalizedUrl: 'https://youtu.be/dQw4w9WgXcQ',
      embeddable: true,
    });
    expect(parseExternalVideoUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share')).toEqual({
      provider: 'youtube',
      normalizedUrl: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      embeddable: true,
    });
    expect(parseExternalVideoUrl('https://vimeo.com/123456789?h=abcdef')).toEqual({
      provider: 'vimeo',
      normalizedUrl: 'https://vimeo.com/123456789',
      embeddable: true,
    });
  });

  it('não reconhece como vídeo domínios parecidos, credenciais, porta e páginas sem vídeo', () => {
    const invalid = [
      '',
      'texto solto',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'https://evil-instagram.com/reel/C8xExemplo123/',
      'https://instagram.com.evil.com/reel/C8xExemplo123/',
      'https://user:pass@www.instagram.com/reel/C8xExemplo123/',
      'https://www.instagram.com:8443/reel/C8xExemplo123/',
      'https://www.instagram.com/perfil_sem_reel/',
      'https://example.com/video.mp4',
    ];
    for (const url of invalid) {
      expect(parseExternalVideoUrl(url), url).toBeNull();
    }
  });

  it('schema aceita null para remover o link', () => {
    expect(externalVideoUrlSchema.parse(null)).toBeNull();
  });
});

// Link de qualquer site e tipo do link (DEC-180, #512). Domínios fictícios ou de exemplo.
describe('parseExternalLinkUrl', () => {
  it('aceita qualquer site https, força https e tira rastreio, fragmento e nada mais', () => {
    expect(parseExternalLinkUrl('https://noticias.example.com/economia/materia-ficticia?id=42&utm_source=zap&fbclid=abc#comentarios'))
      .toBe('https://noticias.example.com/economia/materia-ficticia?id=42');
    expect(parseExternalLinkUrl('http://Blog.Example.com/post')).toBe('https://blog.example.com/post');
    expect(parseExternalLinkUrl('https://musica.example.com/track/1a2b?si=xyz')).toBe('https://musica.example.com/track/1a2b');
    expect(parseExternalLinkUrl('https://example.com')).toBe('https://example.com/');
    // A busca que fica não é recodificada.
    expect(parseExternalLinkUrl('https://busca.example.com/?q=caf%C3%A9%20quente&UTM_Medium=x')).toBe(
      'https://busca.example.com/?q=caf%C3%A9%20quente',
    );
    // Domínio com acento vira punycode, que mostra o endereço de verdade.
    expect(parseExternalLinkUrl('https://exemplo-ação.example.com/a')).toBe('https://xn--exemplo-ao-n5a1c.example.com/a');
  });

  it('recusa protocolo perigoso, credenciais, porta, IP, rede local e domínio reservado', () => {
    const invalid = [
      '',
      'texto solto',
      'example.com',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'ftp://example.com/arquivo',
      'https://usuario:senha@example.com/',
      'https://example.com:8443/',
      'https://192.168.0.10/painel',
      'https://[::1]/',
      'https://localhost/',
      'https://impressora.local/',
      'https://site-invalido.test/video',
      'https://servidor/',
      'https://-ruim.com/',
      // Redirecionadores conhecidos mostrariam um domínio confiável e levariam a outro site.
      'https://www.youtube.com/redirect?q=https%3A%2F%2Fsite-falso.example.com',
      'https://l.instagram.com/?u=https%3A%2F%2Fsite-falso.example.com',
      'https://l.facebook.com/l.php?u=https%3A%2F%2Fsite-falso.example.com',
      'https://www.facebook.com/l.php?u=https%3A%2F%2Fsite-falso.example.com',
      'https://www.google.com/url?q=https%3A%2F%2Fsite-falso.example.com',
      'https://www.google.com.br/url?q=https%3A%2F%2Fsite-falso.example.com',
    ];
    for (const url of invalid) {
      expect(parseExternalLinkUrl(url), url).toBeNull();
      expect(externalVideoUrlSchema.safeParse(url).success, url).toBe(false);
    }
  });

  it('o schema guarda vídeo conhecido no formato antigo e qualquer outro site no novo', () => {
    expect(externalVideoUrlSchema.parse('https://youtu.be/dQw4w9WgXcQ?si=abc')).toBe('https://youtu.be/dQw4w9WgXcQ');
    // Página do YouTube que não é vídeo vira link comum.
    expect(externalVideoUrlSchema.parse('https://www.youtube.com/@canal-ficticio?utm_source=x')).toBe(
      'https://www.youtube.com/@canal-ficticio',
    );
    expect(externalVideoUrlSchema.safeParse(`https://example.com/${'a'.repeat(500)}`).success).toBe(false);
  });
});

describe('linkKindChange', () => {
  const withLink = { externalVideoUrl: 'https://example.com/', externalLinkKind: 'NOTICIA' as const };
  const withoutLink = { externalVideoUrl: null, externalLinkKind: null };

  it('troca, apaga ou mantém o tipo quando há link', () => {
    expect(linkKindChange(withLink, { externalLinkKind: 'MUSICA' })).toEqual({ externalLinkKind: 'MUSICA' });
    expect(linkKindChange(withLink, { externalLinkKind: null })).toEqual({ externalLinkKind: null });
    expect(linkKindChange(withLink, { externalVideoUrl: 'https://outro.example.com/' })).toEqual({});
  });

  it('apagar o link apaga o tipo, e tipo sem link é recusado', () => {
    expect(linkKindChange(withLink, { externalVideoUrl: null })).toEqual({ externalLinkKind: null });
    expect(linkKindChange(withoutLink, { externalLinkKind: null })).toEqual({});
    expect(() => linkKindChange(withoutLink, { externalLinkKind: 'POST' })).toThrow(/cole também o link/);
    expect(() => linkKindChange(withLink, { externalVideoUrl: null, externalLinkKind: 'POST' })).toThrow(
      /cole também o link/,
    );
    expect(linkKindChange(withoutLink, { externalVideoUrl: 'https://example.com/', externalLinkKind: 'POST' })).toEqual({
      externalLinkKind: 'POST',
    });
  });
});

// Aviso de conteúdo sensível no link (DEC-181). Domínios de exemplo.
describe('linkDetailsChange (aviso de conteúdo sensível)', () => {
  const base = {
    externalVideoUrl: 'https://example.com/',
    externalLinkKind: null,
    externalLinkSensitive: false,
    externalLinkSensitiveReason: null,
  };
  const warned = { ...base, externalLinkSensitive: true, externalLinkSensitiveReason: 'Morte ou luto' };
  const noLink = { ...base, externalVideoUrl: null };

  it('liga o aviso com motivo', () => {
    expect(linkDetailsChange(base, { externalLinkSensitive: true, externalLinkSensitiveReason: 'Violência' })).toEqual({
      data: { externalLinkSensitive: true, externalLinkSensitiveReason: 'Violência' },
    });
  });

  it('só o motivo exige o aviso já ligado', () => {
    expect(linkDetailsChange(warned, { externalLinkSensitiveReason: 'Outro motivo' })).toEqual({
      data: { externalLinkSensitiveReason: 'Outro motivo' },
    });
    expect(() => linkDetailsChange(base, { externalLinkSensitiveReason: 'Violência' })).toThrow(/marque o aviso/);
    expect(() =>
      linkDetailsChange(warned, { externalLinkSensitive: false, externalLinkSensitiveReason: 'Violência' }),
    ).toThrow(/marque o aviso/);
  });

  it('tirar o aviso apaga o motivo; apagar o link apaga aviso e motivo', () => {
    expect(linkDetailsChange(warned, { externalLinkSensitive: false }).data).toEqual({
      externalLinkSensitive: false,
      externalLinkSensitiveReason: null,
    });
    expect(linkDetailsChange(warned, { externalVideoUrl: null }).data).toEqual({
      externalLinkKind: null,
      externalLinkSensitive: false,
      externalLinkSensitiveReason: null,
    });
    expect(() => linkDetailsChange(noLink, { externalLinkSensitive: true })).toThrow(/cole também o link/);
    expect(() => linkDetailsChange(warned, { externalVideoUrl: null, externalLinkSensitive: true })).toThrow(
      /cole também o link/,
    );
    // Nada a mudar: sem gravação extra.
    expect(linkDetailsChange(base, {})).toEqual({ data: {} });
  });

  it('apagar o link ou tirar o aviso grava os nulos sempre, sem confiar na leitura (edição ao mesmo tempo)', () => {
    expect(linkDetailsChange(base, { externalVideoUrl: null }).data).toEqual({
      externalLinkKind: null,
      externalLinkSensitive: false,
      externalLinkSensitiveReason: null,
    });
    expect(linkDetailsChange({ ...base, externalLinkSensitive: true }, { externalLinkSensitive: false }).data).toEqual({
      externalLinkSensitive: false,
      externalLinkSensitiveReason: null,
    });
  });
});

describe('externalLinkSensitiveReasonSchema', () => {
  it('tira invisíveis e marcas de direção, junta quebras de linha e trata em branco como sem motivo', () => {
    expect(externalLinkSensitiveReasonSchema.parse('  Morte\n\n ou\tluto ')).toBe('Morte ou luto');
    expect(externalLinkSensitiveReasonSchema.parse('Cena\u202E forte\u200B')).toBe('Cena forte');
    expect(externalLinkSensitiveReasonSchema.parse('\u200B \u2066')).toBeNull();
    expect(externalLinkSensitiveReasonSchema.parse(null)).toBeNull();
    expect(externalLinkSensitiveReasonSchema.safeParse('a'.repeat(101)).success).toBe(false);
    // Os invisíveis não contam no limite.
    expect(externalLinkSensitiveReasonSchema.parse(`${'a'.repeat(100)}\u200B`)).toHaveLength(100);
  });
});

// Até 3 links por registro (DEC-185). Domínios de exemplo.
describe('externalLinksSchema', () => {
  it('normaliza cada link, completa tipo e aviso e só guarda o motivo com o aviso', () => {
    expect(
      externalLinksSchema.parse([
        { url: 'https://noticias.example.com/materia?utm_source=x' },
        { url: 'https://example.com/post', kind: 'POST', sensitive: true, sensitiveReason: ' Cena\n forte ' },
      ]),
    ).toEqual([
      { url: 'https://noticias.example.com/materia', kind: null, sensitive: false, sensitiveReason: null },
      { url: 'https://example.com/post', kind: 'POST', sensitive: true, sensitiveReason: 'Cena forte' },
    ]);
    expect(externalLinksSchema.parse([])).toEqual([]);
  });

  it('recusa mais de 3, link repetido (mesmo normalizado), motivo sem aviso e campo a mais', () => {
    const four = ['a', 'b', 'c', 'd'].map((path) => ({ url: `https://example.com/${path}` }));
    expect(externalLinksSchema.safeParse(four).success).toBe(false);
    const repeated = externalLinksSchema.safeParse([
      { url: 'https://example.com/materia' },
      { url: 'https://example.com/materia?utm_source=x' },
    ]);
    expect(repeated.success).toBe(false);
    expect(repeated.error?.issues[0]).toMatchObject({ path: [1, 'url'], message: 'Esse link já está no registro.' });
    expect(externalLinksSchema.safeParse([{ url: 'https://example.com/', sensitiveReason: 'Violência' }]).success).toBe(false);
    expect(externalLinksSchema.safeParse([{ url: 'https://example.com/', extra: 1 }]).success).toBe(false);
    expect(externalLinksSchema.safeParse([{ url: 'http://localhost/' }]).success).toBe(false);
  });
});

describe('formato de um link só (app ainda não atualizado, DEC-185)', () => {
  const video: ExternalLink = { url: 'https://example.com/video', kind: 'VIDEO', sensitive: false, sensitiveReason: null };
  const news: ExternalLink = { url: 'https://example.com/materia', kind: 'NOTICIA', sensitive: true, sensitiveReason: 'Morte ou luto' };

  it('na criação vira uma lista de um, ou vazia', () => {
    expect(singleLinkToList({})).toEqual([]);
    expect(
      singleLinkToList({ externalVideoUrl: 'https://example.com/video', externalLinkKind: 'VIDEO', externalLinkSensitiveReason: 'x' }),
    ).toEqual([video]);
  });

  it('na edição muda só o primeiro link e mantém os outros', () => {
    expect(applySingleLinkChange([video, news], {})).toBeUndefined();
    expect(applySingleLinkChange([video, news], { externalLinkSensitive: true })).toEqual([
      { ...video, sensitive: true },
      news,
    ]);
    expect(applySingleLinkChange([video, news], { externalVideoUrl: 'https://example.com/outro' })).toEqual([
      { ...video, url: 'https://example.com/outro' },
      news,
    ]);
    expect(applySingleLinkChange([], { externalVideoUrl: 'https://example.com/video', externalLinkKind: 'VIDEO' })).toEqual([
      video,
    ]);
  });

  it('apagar o primeiro sobe os outros; repetido, tipo sem link e motivo sem aviso são recusados', () => {
    expect(applySingleLinkChange([video, news], { externalVideoUrl: null })).toEqual([news]);
    expect(applySingleLinkChange([], { externalVideoUrl: null })).toEqual([]);
    expect(() => applySingleLinkChange([video, news], { externalVideoUrl: news.url })).toThrow(/já está no registro/);
    expect(() => applySingleLinkChange([], { externalLinkKind: 'POST' })).toThrow(/cole também o link/);
    expect(() => applySingleLinkChange([video], { externalLinkSensitiveReason: 'Violência' })).toThrow(/marque o aviso/);
  });
});
