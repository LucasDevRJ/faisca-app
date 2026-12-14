import { describe, expect, it } from 'vitest';
import { externalVideoUrlSchema, parseExternalVideoUrl } from './external-video.js';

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

  it('rejeita domínios não aceitos, protocolos perigosos, credenciais e URLs malformadas', () => {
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
      expect(externalVideoUrlSchema.safeParse(url).success, url).toBe(false);
    }
  });

  it('schema aceita null para remover o link', () => {
    expect(externalVideoUrlSchema.parse(null)).toBeNull();
  });
});
