import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/render';
import { loggedIn, server } from '../../test/server';
import {
  extractSharedLink,
  linkDraftErrors,
  linksFromDrafts,
  linksSummary,
  newLinkDraft,
  parseExternalLink,
  parseExternalVideoUrl,
  recordLinksOf,
  type ExternalLink,
} from './external-video';
import { ExternalLinksList } from './external-links-list';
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

describe('parseExternalVideoUrl e extractSharedLink', () => {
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
    const shared = extractSharedLink({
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

  it('aceita link de qualquer site compartilhado, sem o rastreio (DEC-180)', async () => {
    renderRoute('/compartilhar?text=Li+isso+https%3A%2F%2Fnoticias.example.com%2Fmateria%3Futm_source%3Dzap');

    expect(await screen.findByText('Link')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Registrar com link' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Novo registro de pensamento' })).toHaveAttribute(
      'href',
      '/pensamentos/novo?video=https%3A%2F%2Fnoticias.example.com%2Fmateria',
    );
  });

  it('avisa quando o conteúdo compartilhado não tem link de site', async () => {
    renderRoute('/compartilhar?text=s%C3%B3+um+texto+sem+link');

    expect(await screen.findByText(/Não encontramos um link de site/i)).toBeInTheDocument();
  });
});

// Link de qualquer site e tipo do link (DEC-180, #512). Domínios de exemplo.
describe('parseExternalLink (qualquer site)', () => {
  it('normaliza como a API: https, sem rastreio, porta, credencial nem fragmento', () => {
    const site = parseExternalLink('http://Noticias.Example.com/materia?id=7&utm_source=zap&fbclid=x#topo');
    expect(site).toMatchObject({
      provider: 'site',
      host: 'noticias.example.com',
      normalizedUrl: 'https://noticias.example.com/materia?id=7',
      displayUrl: 'noticias.example.com/materia?…',
      embedUrl: null,
    });
    // Vídeo conhecido continua como vídeo.
    expect(parseExternalLink('https://youtu.be/dQw4w9WgXcQ')?.provider).toBe('youtube');
    // Domínio com acento aparece em punycode, o endereço de verdade.
    expect(parseExternalLink('https://exemplo-ação.example.com/a')?.host).toBe('xn--exemplo-ao-n5a1c.example.com');
  });

  it('recusa o que a API recusa', () => {
    for (const url of [
      'javascript:alert(1)',
      'exemplo.com',
      'https://usuario:senha@example.com/',
      'https://example.com:8443/',
      'https://192.168.0.10/',
      'https://localhost/',
      'https://impressora.local/',
      'https://site.test/',
      'https://www.youtube.com/redirect?q=https%3A%2F%2Fsite-falso.example.com',
      'https://l.instagram.com/?u=https%3A%2F%2Fsite-falso.example.com',
      'https://www.google.com.br/url?q=https%3A%2F%2Fsite-falso.example.com',
    ]) {
      expect(parseExternalLink(url), url).toBeNull();
    }
  });
});

describe('ExternalVideoCard com link de site (DEC-180)', () => {
  it('mostra o tipo e o domínio, não carrega nada do site e confirma antes de abrir', async () => {
    const user = userEvent.setup();
    renderWithQuery(<ExternalVideoCard url="https://noticias.example.com/materia" kind="NOTICIA" />);

    expect(screen.getByText('Notícia')).toBeInTheDocument();
    expect(screen.getByText('noticias.example.com/materia')).toBeInTheDocument();
    expect(document.querySelector('iframe, img')).toBeNull();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Abrir em noticias.example.com' }));
    const dialog = await screen.findByRole('dialog', { name: 'Abrir fora do Faísca?' });
    const open = within(dialog).getByRole('link', { name: 'Abrir' });
    expect(open).toHaveAttribute('href', 'https://noticias.example.com/materia');
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    expect(open).toHaveAttribute('referrerpolicy', 'no-referrer');

    await user.click(within(dialog).getByRole('button', { name: 'Voltar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // O foco volta ao botão que abriu a confirmação.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Abrir em noticias.example.com' })).toHaveFocus());
  });

  it('sem tipo, o selo diz Link; em vídeo, o tipo aparece ao lado da plataforma', () => {
    renderWithQuery(
      <>
        <ExternalVideoCard url="https://musica.example.com/faixa/1" />
        <ExternalVideoCard url="https://youtu.be/dQw4w9WgXcQ" kind="MUSICA" />
      </>,
    );
    expect(screen.getByText('Link')).toBeInTheDocument();
    expect(screen.getByText('YouTube')).toBeInTheDocument();
    expect(screen.getByText('Música')).toBeInTheDocument();
  });
});

describe('ExternalVideoCard com aviso de conteúdo sensível (DEC-181)', () => {
  it('esconde o link e mostra o motivo; "Ver mesmo assim" revela e "Ocultar de novo" esconde', async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <ExternalVideoCard
        url="https://noticias.example.com/materia"
        kind="NOTICIA"
        sensitive
        sensitiveReason="Morte ou luto"
      />,
    );

    expect(screen.getByText('Conteúdo sensível')).toBeInTheDocument();
    expect(screen.getByText('Notícia')).toBeInTheDocument();
    expect(screen.getByText('Morte ou luto')).toBeInTheDocument();
    expect(screen.queryByText(/noticias\.example\.com/)).not.toBeInTheDocument();
    expect(document.querySelector('iframe, img, a')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Ver mesmo assim' }));
    expect(screen.getByRole('button', { name: 'Abrir em noticias.example.com' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ocultar de novo' })).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Ocultar de novo' }));
    expect(screen.queryByText(/noticias\.example\.com/)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ver mesmo assim' })).toHaveFocus());
  });

  it('a revelação vale só nesta visita: ao voltar, o link está escondido de novo', async () => {
    const user = userEvent.setup();
    const card = <ExternalVideoCard url="https://youtu.be/dQw4w9WgXcQ" sensitive sensitiveReason={null} />;
    const { unmount } = renderWithQuery(card);
    expect(screen.queryByText('Motivo:', { exact: false })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver mesmo assim' }));
    expect(screen.getByRole('button', { name: 'Carregar vídeo externo' })).toBeInTheDocument();
    unmount();

    renderWithQuery(card);
    expect(screen.getByRole('button', { name: 'Ver mesmo assim' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Carregar vídeo externo' })).not.toBeInTheDocument();
  });
});

// Até 3 links por registro (DEC-185). Domínios de exemplo.
describe('lista de links (DEC-185)', () => {
  const music: ExternalLink = { url: 'https://musica.example.com/faixa/1', kind: 'MUSICA', sensitive: false, sensitiveReason: null };
  const news: ExternalLink = { url: 'https://noticias.example.com/materia', kind: 'NOTICIA', sensitive: true, sensitiveReason: 'Cena forte' };

  it('lê a lista da API e, sem ela, o link só de antes', () => {
    expect(recordLinksOf({ externalLinks: [music, news], externalVideoUrl: music.url })).toEqual([music, news]);
    expect(recordLinksOf({ externalVideoUrl: news.url, externalLinkKind: 'NOTICIA', externalLinkSensitive: true, externalLinkSensitiveReason: 'Cena forte' })).toEqual([news]);
    expect(recordLinksOf({ externalVideoUrl: null })).toEqual([]);
  });

  it('resume quantos são e quantos têm aviso', () => {
    expect(linksSummary([music])).toBe('1 link');
    expect(linksSummary([music, news])).toBe('2 links · 1 com aviso');
    expect(linksSummary([news, { ...music, sensitive: true }])).toBe('2 links · 2 com aviso');
  });

  it('confere e monta a lista como a API: sem vazios, sem repetidos, motivo só com aviso', () => {
    const drafts = [
      newLinkDraft({ url: 'https://noticias.example.com/materia?utm_source=zap', kind: 'NOTICIA', sensitive: true, sensitiveReason: ' Cena\n forte ' }),
      newLinkDraft(),
      newLinkDraft({ url: 'https://musica.example.com/faixa/1', kind: 'MUSICA', sensitiveReason: 'sobra' }),
    ];
    expect(linkDraftErrors(drafts)).toEqual({});
    expect(linksFromDrafts(drafts)).toEqual([news, music]);

    const repeated = [newLinkDraft({ url: news.url }), newLinkDraft({ url: `${news.url}?fbclid=x` })];
    expect(linkDraftErrors(repeated)).toEqual({ 'externalLinks.1.url': 'Esse link já está no registro.' });
    expect(linkDraftErrors([newLinkDraft({ url: 'http://localhost/' })])).toEqual({
      'externalLinks.0.url': 'Use o link de um site, como https://exemplo.com.br.',
    });
    expect(linkDraftErrors([newLinkDraft({ url: news.url, sensitive: true, sensitiveReason: 'a'.repeat(101) })])).toEqual({
      'externalLinks.0.sensitiveReason': 'O motivo pode ter até 100 caracteres.',
    });
  });

  it('no cartão, um link só aparece como antes; com mais, o resumo e um bloco por link', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(<ExternalLinksList links={[music]} />);
    expect(screen.queryByText(/1 link/)).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir em musica.example.com' })).toBeInTheDocument();
    unmount();

    renderWithQuery(<ExternalLinksList links={[music, news]} />);
    expect(screen.getByText('2 links · 1 com aviso')).toBeInTheDocument();
    const [first, second] = within(screen.getByRole('list', { name: 'Links do registro' })).getAllByRole('listitem');
    expect(within(first!).getByRole('button', { name: 'Abrir em musica.example.com' })).toBeInTheDocument();
    expect(within(second!).getByText('Conteúdo sensível')).toBeInTheDocument();
    await user.click(within(second!).getByRole('button', { name: 'Ver mesmo assim' }));
    expect(within(second!).getByRole('button', { name: 'Abrir em noticias.example.com' })).toBeInTheDocument();
    expect(within(first!).queryByText('Conteúdo sensível')).not.toBeInTheDocument();
  });
});
