import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/render';
import { loggedIn, server } from '../../test/server';
import { extractSharedVideoUrl, parseExternalVideoUrl } from './external-video';
import { ExternalVideoCard } from './external-video-card';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

beforeEach(() => {
  server.use(loggedIn);
});

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('parseExternalVideoUrl e extractSharedVideoUrl', () => {
  it('normaliza links de Instagram Reels, TikTok, YouTube e Vimeo e monta embedUrl segura', () => {
    const ig = parseExternalVideoUrl('https://www.instagram.com/reel/C8xExemplo123/?igsh=abc');
    expect(ig?.provider).toBe('instagram');
    expect(ig?.normalizedUrl).toBe('https://www.instagram.com/reel/C8xExemplo123/');
    expect(ig?.embedUrl).toBe('https://www.instagram.com/reel/C8xExemplo123/embed/');

    const yt = parseExternalVideoUrl('https://youtu.be/dQw4w9WgXcQ?si=123');
    expect(yt?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');

    const shortTikTok = parseExternalVideoUrl('https://vm.tiktok.com/ZMExemplo12/');
    expect(shortTikTok?.provider).toBe('tiktok');
    expect(shortTikTok?.embedUrl).toBeNull();
  });

  it('extrai link válido misturado com texto vindo do menu Compartilhar do celular', () => {
    const shared = extractSharedVideoUrl({
      text: 'Olha esse vídeo https://www.instagram.com/reel/C8xExemplo123/?igsh=xyz incrível',
    });
    expect(shared?.normalizedUrl).toBe('https://www.instagram.com/reel/C8xExemplo123/');
  });
});

describe('ExternalVideoCard', () => {
  it('não carrega iframe antes do toque e oferece Abrir no Instagram sempre visível', async () => {
    const user = userEvent.setup();
    renderWithQuery(<ExternalVideoCard url="https://www.instagram.com/reel/C8xExemplo123/" />);

    expect(document.querySelector('iframe')).toBeNull();
    const openLink = screen.getByRole('link', { name: 'Abrir no Instagram' });
    expect(openLink).toHaveAttribute('href', 'https://www.instagram.com/reel/C8xExemplo123/');
    expect(openLink).toHaveAttribute('target', '_blank');
    expect(openLink).toHaveAttribute('rel', 'noopener noreferrer');

    await user.click(screen.getByRole('button', { name: 'Carregar vídeo externo' }));

    const iframe = document.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe).toHaveAttribute('src', 'https://www.instagram.com/reel/C8xExemplo123/embed/');
    expect(iframe).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(screen.getByRole('link', { name: 'Abrir no Instagram' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ocultar player' }));
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('para link curto do TikTok, mostra apenas Abrir no TikTok sem botão de iframe', () => {
    renderWithQuery(<ExternalVideoCard url="https://vm.tiktok.com/ZMExemplo12/" />);

    expect(screen.queryByRole('button', { name: 'Carregar vídeo externo' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir no TikTok' })).toHaveAttribute(
      'href',
      'https://vm.tiktok.com/ZMExemplo12/',
    );
  });
});

describe('/compartilhar (Web Share Target)', () => {
  it('reconhece vídeo compartilhado e leva para Pensamentos ou Tensão com o link preenchido', async () => {
    renderRoute('/compartilhar?text=Veja+https%3A%2F%2Fwww.instagram.com%2Freel%2FC8xExemplo123%2F');

    expect(await screen.findByText('Instagram')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Novo registro de pensamento' })).toHaveAttribute(
      'href',
      '/pensamentos/novo?video=https%3A%2F%2Fwww.instagram.com%2Freel%2FC8xExemplo123%2F',
    );
    expect(screen.getByRole('link', { name: 'Novo episódio de tensão' })).toHaveAttribute(
      'href',
      '/tensao/novo?video=https%3A%2F%2Fwww.instagram.com%2Freel%2FC8xExemplo123%2F',
    );
  });

  it('avisa quando o conteúdo compartilhado não tem um link de vídeo aceito', async () => {
    renderRoute('/compartilhar?url=https%3A%2F%2Fexample.com%2Fartigo');

    expect(await screen.findByText(/Não encontramos um link compatível/i)).toBeInTheDocument();
  });
});
