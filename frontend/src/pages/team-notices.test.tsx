import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { SessionUser } from '../features/auth/auth-api';
import type { TeamNotice, TherapistTeamNotice } from '../features/team-notices/team-notices-api';
import { renderRoute } from '../test/render';
import { apiError, fakeUser, server } from '../test/server';

const therapistUser: SessionUser = {
  ...fakeUser,
  name: 'Tereza Fictícia',
  email: 'tereza@faisca.test',
  profiles: { patient: false, therapist: true },
  professionalKind: 'PSICOLOGIA',
};

const teamSupportUser: SessionUser = {
  ...fakeUser,
  name: 'Equipe Fictícia',
  email: 'equipe@faisca.test',
  profiles: { patient: true, therapist: false },
  isTeamSupport: true,
};

const sampleNotice: TeamNotice = {
  id: '00000000-0000-4000-8000-000000000701',
  body: 'Manutenção programada no domingo às 6h.',
  createdAt: '2026-12-02T12:00:00.000Z',
  updatedAt: '2026-12-02T12:00:00.000Z',
};

describe('Mural da equipe — profissional (/pacientes e /avisos-equipe)', () => {
  it('esconde o cartão em Meus pacientes quando não há avisos da equipe', async () => {
    server.use(http.get('*/api/auth/me', () => HttpResponse.json({ user: therapistUser })));

    renderRoute('/pacientes');

    await screen.findByRole('heading', { level: 1, name: 'Meus pacientes' });
    expect(screen.queryByRole('region', { name: 'Avisos da equipe do Faísca' })).not.toBeInTheDocument();
  });

  it('mostra o cartão com selo Novo em Meus pacientes e abre /avisos-equipe marcando como visto uma vez', async () => {
    const user = userEvent.setup();
    const notices: TherapistTeamNotice[] = [
      { ...sampleNotice, seen: false },
      {
        id: '00000000-0000-4000-8000-000000000702',
        body: 'Aviso anterior já visto.',
        createdAt: '2026-11-28T12:00:00.000Z',
        updatedAt: '2026-11-29T12:00:00.000Z',
        seen: true,
      },
    ];
    const seenCalls: string[][] = [];
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: therapistUser })),
      http.get('*/api/therapist/team-notices', () => HttpResponse.json({ notices, unseenCount: 1 })),
      http.put('*/api/therapist/team-notices/seen', async ({ request }) => {
        const payload = (await request.json()) as { ids: string[] };
        seenCalls.push(payload.ids);
        return HttpResponse.json({
          notices: notices.map((n) => ({ ...n, seen: true })),
          unseenCount: 0,
        });
      }),
    );

    renderRoute('/pacientes');

    const card = await screen.findByRole('region', { name: 'Avisos da equipe do Faísca' });
    expect(within(card).getByText('Novo')).toBeInTheDocument();
    expect(within(card).getByText(sampleNotice.body)).toBeInTheDocument();

    await user.click(within(card).getByRole('link', { name: 'Ver avisos da equipe' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Avisos da equipe do Faísca' })).toBeInTheDocument();
    expect(screen.getByText(sampleNotice.body)).toBeInTheDocument();
    expect(screen.getByText('Aviso anterior já visto.')).toBeInTheDocument();
    expect(screen.getByText(/editado em/)).toBeInTheDocument();
    // O selo Novo continua visível durante aquela visita (DEC-080, DEC-155).
    expect(screen.getByText('Novo')).toBeInTheDocument();

    await waitFor(() => expect(seenCalls).toEqual([[sampleNotice.id]]));
  });

  it('mostra erro amigável quando a lista de avisos da equipe falha', async () => {
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: therapistUser })),
      http.get('*/api/therapist/team-notices', () =>
        apiError(500, 'INTERNAL_ERROR', 'Erro ao carregar avisos da equipe.'),
      ),
    );

    renderRoute('/avisos-equipe');

    expect(await screen.findByRole('alert')).toHaveTextContent('Erro ao carregar avisos da equipe.');
  });
});

describe('Mural da equipe — acesso e gestão (/conta e /equipe/avisos)', () => {
  it('esconde a Área da equipe em Conta e bloqueia /equipe/avisos sem chamar a API para conta comum', async () => {
    let called = false;
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: therapistUser })),
      http.get('*/api/team/notices', () => {
        called = true;
        return apiError(403, 'FORBIDDEN', 'Acesso restrito.');
      }),
    );

    renderRoute('/conta');
    await screen.findByRole('heading', { level: 1, name: 'Conta' });
    expect(screen.queryByRole('region', { name: 'Área da equipe' })).not.toBeInTheDocument();

    renderRoute('/equipe/avisos');
    expect(await screen.findByRole('alert')).toHaveTextContent(/restrita às contas autorizadas da equipe/i);
    expect(called).toBe(false);
  });

  it('permite à equipe autorizada abrir por Conta, validar, publicar, editar e apagar avisos', async () => {
    const user = userEvent.setup();
    let list: TeamNotice[] = [];
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: teamSupportUser })),
      http.get('*/api/team/notices', () => HttpResponse.json({ notices: list })),
      http.post('*/api/team/notices', async ({ request }) => {
        const { body } = (await request.json()) as { body: string };
        const created: TeamNotice = {
          id: sampleNotice.id,
          body,
          createdAt: '2026-12-03T12:00:00.000Z',
          updatedAt: '2026-12-03T12:00:00.000Z',
        };
        list = [created, ...list];
        return HttpResponse.json({ notice: created }, { status: 201 });
      }),
      http.patch('*/api/team/notices/:id', async ({ params, request }) => {
        const { body } = (await request.json()) as { body: string };
        const updated: TeamNotice = {
          ...(list.find((n) => n.id === params.id) ?? sampleNotice),
          body,
          updatedAt: '2026-12-03T13:00:00.000Z',
        };
        list = list.map((n) => (n.id === params.id ? updated : n));
        return HttpResponse.json({ notice: updated });
      }),
      http.delete('*/api/team/notices/:id', ({ params }) => {
        list = list.filter((n) => n.id !== params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderRoute('/conta');
    const teamArea = await screen.findByRole('region', { name: 'Área da equipe' });
    await user.click(within(teamArea).getByRole('link', { name: 'Abrir mural da equipe' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Mural da equipe' })).toBeInTheDocument();
    expect(await screen.findByText('Nenhum aviso publicado ainda.')).toBeInTheDocument();

    // Validação local de texto vazio.
    await user.click(screen.getByRole('button', { name: 'Publicar aviso' }));
    expect(screen.getByText('Escreva o aviso.')).toBeInTheDocument();

    // Publicação.
    const field = screen.getByRole('textbox', { name: 'Aviso' });
    await user.type(field, 'Novidade para psicólogas e psiquiatras.');
    await user.click(screen.getByRole('button', { name: 'Publicar aviso' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Aviso publicado.');
    expect(screen.getByText('Novidade para psicólogas e psiquiatras.')).toBeInTheDocument();

    // Edição.
    await user.click(screen.getByRole('button', { name: /Editar o aviso/ }));
    const dialog = screen.getByRole('dialog', { name: 'Editar aviso da equipe' });
    const editField = within(dialog).getByRole('textbox', { name: 'Aviso' });
    await user.clear(editField);
    await user.type(editField, 'Novidade atualizada para profissionais.');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Aviso atualizado.');
    expect(screen.getByText('Novidade atualizada para profissionais.')).toBeInTheDocument();

    // Exclusão com confirmação.
    await user.click(screen.getByRole('button', { name: /Apagar o aviso/ }));
    const deleteDialog = screen.getByRole('dialog', { name: 'Apagar este aviso?' });
    await user.click(within(deleteDialog).getByRole('button', { name: 'Apagar aviso' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Aviso apagado.');
    expect(await screen.findByText('Nenhum aviso publicado ainda.')).toBeInTheDocument();
  });

  it('mostra mensagem amigável ao atingir o limite de publicações (429)', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: teamSupportUser })),
      http.get('*/api/team/notices', () => HttpResponse.json({ notices: [] })),
      http.post('*/api/team/notices', () => apiError(429, 'RATE_LIMIT', 'Muitas tentativas.')),
    );

    renderRoute('/equipe/avisos');
    await screen.findByRole('heading', { level: 1, name: 'Mural da equipe' });
    await user.type(screen.getByRole('textbox', { name: 'Aviso' }), 'Aviso de teste.');
    await user.click(screen.getByRole('button', { name: 'Publicar aviso' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Você publicou vários avisos seguidos. Tente de novo daqui a pouco.',
    );
  });
});
