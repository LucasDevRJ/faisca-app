import { screen, waitFor, within } from '@testing-library/react';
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
        membership: submitted ? { status: 'LEFT', avatarKey: 'folha:areia' } : null,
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
    await user.click(screen.getByRole('button', { name: 'Escolher figura' }));
    await user.click(screen.getByRole('button', { name: 'Broto' }));
    await user.click(screen.getByRole('button', { name: 'Lavanda' }));
    expect(screen.getByText('Broto · Lavanda')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText('Figura padrão')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Escolher figura' }));
    await user.click(screen.getByRole('button', { name: 'Lua' }));
    await user.click(screen.getByRole('button', { name: 'Oceano' }));
    await user.click(screen.getByRole('button', { name: 'Usar esta figura' }));
    expect(screen.getByRole('button', { name: 'Alterar figura' })).toHaveFocus();
    await user.click(screen.getByRole('checkbox', { name: 'Confirmo que tenho 18 anos ou mais.' }));
    await user.click(screen.getByRole('checkbox', { name: 'Li e aceito as regras da comunidade.' }));
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }));

    expect(await screen.findByText('Pedido enviado. A psicóloga precisa aprovar sua entrada.')).toBeInTheDocument();
    expect(submitted).toEqual({
      displayName: 'Sol Fictícia',
      adultConfirmed: true,
      rulesAccepted: true,
      announceOnJoin: false,
      avatarKey: 'lua:oceano',
    });
    expect(await screen.findByText('Folha · Areia')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }));
    await waitFor(() => expect(submitted).not.toHaveProperty('avatarKey'));
  });

  it('identifica o conteúdo próprio e aponta comentários apenas para publicações disponíveis', async () => {
    const timestamp = '2026-12-03T12:00:00.000Z';
    const fields = { authorDisplayName: 'Ipê', authorKind: 'PATIENT', status: 'PUBLISHED', moderationMessage: null, createdAt: timestamp, updatedAt: timestamp };
    const source = { ...fields, id: 'publicacao-lua', body: 'Hoje consegui retomar a leitura.', isOwn: false, avatarKey: 'lua:lavanda' };
    const ownComment = { ...fields, id: 'comentario-proprio', postId: source.id, body: 'Que bom!', isOwn: true, avatarKey: 'broto:salvia' };
    const deleted = { ...fields, id: 'publicacao-apagada', body: 'Esta publicação foi apagada pela pessoa autora.', authorDisplayName: 'Pessoa da comunidade', status: 'DELETED', avatarKey: null };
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
    expect(parent.querySelector('[data-community-figure="lua:lavanda"]')).toHaveAttribute('aria-hidden', 'true');
    expect(parent.querySelector('[data-community-figure="broto:salvia"]')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText(deleted.body).closest('article')?.querySelector('[data-community-figure]')).toBeNull();
    expect(within(parent).getAllByRole('paragraph').find((paragraph) => paragraph.textContent === 'Ipê')).toBeTruthy();
    expect(within(screen.getByText('Consegui caminhar dez minutos.').closest('article')!).getByText('Você', { exact: true })).toBeInTheDocument();
    expect(screen.getByText('Publicação indisponível.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /publicação foi apagada/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('Você', { exact: true })).toHaveLength(2);
  });

  it('mantém a escolha aberta se a gravação falhar e volta ao padrão após salvar', async () => {
    const user = userEvent.setup();
    let avatarKey: string | null = 'concha:areia';
    let calls = 0;
    server.use(loggedIn,
      http.get('*/api/community', () => HttpResponse.json({
        available: true, community: { id: 'grupo-ficticio', moderationReviewer: 'PLATFORM' },
        membership: { status: 'ACTIVE', displayName: 'Ipê', avatarKey }, feed: { events: [], posts: [] }, myContent: [],
      })),
      http.put('*/api/community/avatar', async ({ request }) => {
        calls++;
        if (calls === 1) return HttpResponse.json({ error: { message: 'Não foi possível salvar a figura.' } }, { status: 500 });
        const body = await request.json() as { avatarKey: string | null };
        avatarKey = body.avatarKey;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRoute('/comunidade');

    const trigger = await screen.findByRole('button', { name: 'Alterar figura' });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Usar padrão' }));
    await user.click(screen.getByRole('button', { name: 'Salvar figura' }));
    expect(await screen.findByText('Não foi possível salvar a figura.')).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Salvar figura' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Salvar figura' }));
    expect(await screen.findByText('Figura salva.')).toBeInTheDocument();
    expect(avatarKey).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
