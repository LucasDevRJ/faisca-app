import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../test/render';
import { loggedIn, server } from '../test/server';

describe('/comunidade', () => {
  it('pede entrada após confirmar 18+, aceitar as regras e escolher apelido', async () => {
    const user = userEvent.setup();
    let submitted: unknown;
    server.use(
      loggedIn,
      http.get('*/api/community', () => HttpResponse.json({
        available: true,
        community: { id: '00000000-0000-4000-8000-000000000040', moderationReviewer: 'THERAPIST' },
        membership: null,
        feed: null,
        myContent: [],
      })),
      http.post('*/api/community/join', async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json({ status: 'REQUESTED' }, { status: 201 });
      }),
    );
    renderRoute('/comunidade');

    expect(await screen.findByRole('button', { name: 'Enviar pedido' })).toBeDisabled();
    expect(screen.getAllByText(/A psicóloga responsável revisará cada publicação e comentário/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('listitem')[3]).toHaveTextContent('A equipe da plataforma continua disponível como apoio.');
    await user.type(await screen.findByLabelText('Apelido na comunidade'), 'Sol Fictícia');
    await user.click(screen.getByRole('checkbox', { name: 'Confirmo que tenho 18 anos ou mais.' }));
    await user.click(screen.getByRole('checkbox', { name: 'Li e aceito as regras da comunidade.' }));
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }));

    expect(await screen.findByText('Pedido enviado. A psicóloga precisa aprovar sua entrada.')).toBeInTheDocument();
    expect(submitted).toEqual({
      displayName: 'Sol Fictícia',
      adultConfirmed: true,
      rulesAccepted: true,
      announceOnJoin: false,
    });
  });

  it('identifica o conteúdo próprio e aponta comentários apenas para publicações disponíveis', async () => {
    const timestamp = '2026-12-03T12:00:00.000Z';
    const fields = { authorDisplayName: 'Ipê', authorKind: 'PATIENT', status: 'PUBLISHED', moderationMessage: null, createdAt: timestamp, updatedAt: timestamp };
    const source = { ...fields, id: 'publicacao-lua', body: 'Hoje consegui retomar a leitura.', isOwn: false };
    const ownComment = { ...fields, id: 'comentario-proprio', postId: source.id, body: 'Que bom!', isOwn: true };
    const deleted = { ...fields, id: 'publicacao-apagada', body: 'Esta publicação foi apagada pela pessoa autora.', authorDisplayName: 'Pessoa da comunidade', status: 'DELETED' };
    server.use(loggedIn, http.get('*/api/community', () => HttpResponse.json({
      available: true,
      community: { id: 'comunidade-ficticia', moderationReviewer: 'PLATFORM' },
      membership: { status: 'ACTIVE' },
      feed: { events: [], posts: [
        { ...source, comments: [ownComment] },
        { ...fields, id: 'publicacao-propria', body: 'Consegui caminhar dez minutos.', isOwn: true },
        deleted,
      ] },
      myContent: [
        { ...ownComment, kind: 'COMMENT' },
        { ...ownComment, kind: 'COMMENT', id: 'comentario-sem-fonte', postId: deleted.id, body: 'Outro comentário.' },
      ],
    })));
    renderRoute('/comunidade');

    const link = await screen.findByRole('link', { name: 'Em: Hoje consegui retomar a leitura.' });
    expect(link).toHaveAttribute('href', '#comunidade-publicacao-publicacao-lua');
    const parent = screen.getByText(source.body).closest('article')!;
    expect(parent).toHaveAttribute('id', 'comunidade-publicacao-publicacao-lua');
    expect(parent).toHaveAttribute('tabindex', '-1');
    expect(within(parent).getAllByText('Você', { exact: true })).toHaveLength(1);
    expect(within(parent).getAllByRole('paragraph').find((paragraph) => paragraph.textContent === 'Ipê')).toBeTruthy();
    expect(within(screen.getByText('Consegui caminhar dez minutos.').closest('article')!).getByText('Você', { exact: true })).toBeInTheDocument();
    expect(screen.getByText('Publicação indisponível.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /publicação foi apagada/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('Você', { exact: true })).toHaveLength(2);
  });
});
