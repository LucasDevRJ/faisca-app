import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '../features/auth/auth-api';
import type { TeamConversationSummary, TeamMessage } from '../features/team-conversations/team-conversations-api';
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

const CONV_ID = '00000000-0000-4000-8000-000000000801';
const MSG_1: TeamMessage = {
  id: '00000000-0000-4000-8000-000000000811',
  mine: true,
  senderRole: 'THERAPIST',
  topic: 'SUGESTAO',
  body: 'Sugestão fictícia sobre o filtro da lista.',
  createdAt: '2026-12-03T12:00:00.000Z',
};
const MSG_2: TeamMessage = {
  id: '00000000-0000-4000-8000-000000000812',
  mine: false,
  senderRole: 'TEAM',
  topic: 'SUGESTAO',
  body: 'Obrigada pela sugestão! Vamos avaliar na próxima versão.',
  createdAt: '2026-12-03T13:00:00.000Z',
};

describe('Conversa com a equipe — profissional (/pacientes e /conversa-equipe)', () => {
  it('pede o aceite de privacidade antes de carregar a conversa quando teamSupport é false', async () => {
    let called = false;
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: {
            ...therapistUser,
            privacyUpToDate: false,
            privacyAreas: { ...therapistUser.privacyAreas, teamSupport: false },
          },
        }),
      ),
      http.get('*/api/therapist/team-conversation', () => {
        called = true;
        return apiError(403, 'PRIVACY_CONSENT_REQUIRED', 'Aceite necessário.');
      }),
    );

    renderRoute('/conversa-equipe');

    expect(await screen.findByRole('heading', { level: 2, name: 'Antes de começar' })).toBeInTheDocument();
    expect(screen.getByText(/a conversa com a equipe/i)).toBeInTheDocument();
    expect(called).toBe(false);
  });

  it('mostra o cartão discreto em Meus pacientes quando há resposta não lida da equipe', async () => {
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: therapistUser })),
      http.get('*/api/therapist/team-conversation/unread', () => HttpResponse.json({ unread: true })),
    );

    renderRoute('/pacientes');

    const card = await screen.findByRole('region', { name: 'Conversa com a equipe do Faísca' });
    expect(within(card).getByText('Novo')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Abrir conversa' })).toHaveAttribute('href', '/conversa-equipe');
  });

  it('mostra aviso fixo, envia mensagem, marca como vista, baixa cópia .txt e apaga conversa com confirmação', async () => {
    const user = userEvent.setup();
    let messages: TeamMessage[] = [];
    const seenIds: string[] = [];
    let deleted = false;

    const createObjectURL = vi.fn(() => 'blob:faisca-test');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      server.use(
        http.get('*/api/auth/me', () => HttpResponse.json({ user: therapistUser })),
        http.get('*/api/therapist/team-conversation', () =>
          HttpResponse.json({
            conversationId: messages.length ? CONV_ID : null,
            messages,
            next: null,
            unread: false,
            lastTopic: messages[0]?.topic ?? null,
          }),
        ),
        http.post('*/api/therapist/team-conversation/messages', async ({ request }) => {
          const payload = (await request.json()) as { topic: TeamMessage['topic']; body: string };
          const created: TeamMessage = {
            ...MSG_1,
            topic: payload.topic,
            body: payload.body,
          };
          messages = [created, ...messages];
          return HttpResponse.json({ conversationId: CONV_ID, message: created }, { status: 201 });
        }),
        http.put('*/api/therapist/team-conversation/seen', async ({ request }) => {
          const payload = (await request.json()) as { lastMessageId: string };
          seenIds.push(payload.lastMessageId);
          return new HttpResponse(null, { status: 204 });
        }),
        http.delete('*/api/therapist/team-conversation', () => {
          deleted = true;
          messages = [];
          return new HttpResponse(null, { status: 204 });
        }),
      );

      renderRoute('/conversa-equipe');

      expect(await screen.findByRole('heading', { level: 1, name: 'Conversa com a equipe' })).toBeInTheDocument();
      expect(
        screen.getByText(
          'Não escreva nomes nem dados dos seus pacientes. Para falar de um registro, descreva a tela, sem o conteúdo.',
        ),
      ).toBeInTheDocument();

      // Validação de mensagem vazia.
      await user.click(await screen.findByRole('button', { name: 'Enviar mensagem' }));
      expect(screen.getByText('Escreva sua mensagem antes de enviar.')).toBeInTheDocument();

      // Escolher assunto e enviar.
      await user.selectOptions(screen.getByLabelText('Assunto'), 'REVISAO_TEXTOS');
      await user.type(screen.getByLabelText('Sua mensagem'), 'Texto de revisão fictício.');
      await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

      expect(await screen.findByText('Mensagem enviada para a equipe.')).toBeInTheDocument();
      expect(screen.getByText('Texto de revisão fictício.')).toBeInTheDocument();
      await waitFor(() => expect(seenIds).toEqual([MSG_1.id]));

      // Baixar cópia .txt.
      await user.click(screen.getByRole('button', { name: 'Baixar cópia (.txt)' }));
      await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
      expect(clickSpy).toHaveBeenCalled();

      // Apagar conversa com confirmação.
      await user.click(screen.getByRole('button', { name: 'Apagar conversa' }));
      const dialog = screen.getByRole('dialog', { name: 'Apagar conversa com a equipe?' });
      await user.click(within(dialog).getByRole('button', { name: 'Apagar conversa' }));

      await waitFor(() => expect(deleted).toBe(true));
      expect(await screen.findByText('Conversa apagada.')).toBeInTheDocument();
    } finally {
      clickSpy.mockRestore();
    }
  });
});

describe('Conversa com a equipe — gestão pela equipe (/conta e /equipe/conversas)', () => {
  it('bloqueia /equipe/conversas sem chamar a API para conta sem isTeamSupport', async () => {
    let called = false;
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: therapistUser })),
      http.get('*/api/team/conversations', () => {
        called = true;
        return apiError(403, 'FORBIDDEN', 'Acesso restrito.');
      }),
    );

    renderRoute('/equipe/conversas');
    expect(await screen.findByRole('alert')).toHaveTextContent(/restrita às contas autorizadas da equipe/i);
    expect(called).toBe(false);
  });

  it('permite à equipe abrir a caixa por Conta, ler a conversa, marcar como vista e responder', async () => {
    const user = userEvent.setup();
    const seenIds: string[] = [];
    let threadMessages: TeamMessage[] = [
      { ...MSG_1, mine: false },
    ];
    const summaries: TeamConversationSummary[] = [
      {
        id: CONV_ID,
        therapist: {
          name: 'Tereza Fictícia',
          email: 'tereza@faisca.test',
          professionalKind: 'PSICOLOGIA',
        },
        unread: true,
        lastTopic: 'SUGESTAO',
        lastMessage: {
          preview: MSG_1.body,
          mine: false,
          createdAt: MSG_1.createdAt,
        },
        updatedAt: MSG_1.createdAt,
      },
    ];

    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: teamSupportUser })),
      http.get('*/api/team/conversations', () => HttpResponse.json({ conversations: summaries })),
      http.get(`*/api/team/conversations/${CONV_ID}`, () =>
        HttpResponse.json({
          conversation: {
            id: CONV_ID,
            therapist: summaries[0]!.therapist,
            unread: false,
            lastTopic: 'SUGESTAO',
          },
          messages: threadMessages,
          next: null,
        }),
      ),
      http.put(`*/api/team/conversations/${CONV_ID}/seen`, async ({ request }) => {
        const payload = (await request.json()) as { lastMessageId: string };
        seenIds.push(payload.lastMessageId);
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`*/api/team/conversations/${CONV_ID}/messages`, async ({ request }) => {
        const payload = (await request.json()) as { body: string };
        const created: TeamMessage = { ...MSG_2, mine: true, body: payload.body };
        threadMessages = [created, ...threadMessages];
        return HttpResponse.json({ conversationId: CONV_ID, message: created }, { status: 201 });
      }),
    );

    renderRoute('/conta');
    const teamArea = await screen.findByRole('region', { name: 'Área da equipe' });
    await user.click(within(teamArea).getByRole('link', { name: 'Abrir conversas com profissionais' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Conversas com profissionais' })).toBeInTheDocument();
    expect(await screen.findByText('Novo')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /Tereza Fictícia/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Tereza Fictícia' })).toBeInTheDocument();
    expect(screen.getByText(MSG_1.body)).toBeInTheDocument();
    await waitFor(() => expect(seenIds).toEqual([MSG_1.id]));

    await user.type(screen.getByLabelText('Resposta da equipe'), 'Resposta fictícia da equipe.');
    await user.click(screen.getByRole('button', { name: 'Enviar resposta' }));

    expect(await screen.findByText('Resposta enviada.')).toBeInTheDocument();
    expect(screen.getByText('Resposta fictícia da equipe.')).toBeInTheDocument();
  });
});
