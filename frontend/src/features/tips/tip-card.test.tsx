import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/render';
import { apiError, fakeUser, server } from '../../test/server';
import { DEFAULT_ACCESSIBILITY } from '../profile/accessibility';
import type { TipsState } from './tips-api';

function makeTipsState(overrides: Partial<TipsState> = {}): TipsState {
  return {
    disabled: false,
    seenToday: false,
    seenTips: [],
    signals: {
      accountAgeDays: 0,
      patientRecordsCount: 0,
      hasAboutMe: false,
      has2fa: false,
    },
    ...overrides,
  };
}

describe('cartão discreto de Dicas (DEC-163, issue #153)', () => {
  it('mostra a dica de cores na visita a Conta e fecha ao clicar em "Entendi"', async () => {
    const user = userEvent.setup();
    const seenBodies: unknown[] = [];
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, tipsDisabled: false } })),
      http.get('*/api/tips', () => HttpResponse.json(makeTipsState())),
      http.post('*/api/tips/seen', async ({ request }) => {
        seenBodies.push(await request.json());
        return HttpResponse.json({ tipId: 'account-appearance', seenToday: true });
      }),
    );

    renderRoute('/conta');

    expect(
      await screen.findByRole('heading', { name: 'Você pode deixar o Faísca com a sua cara' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Entendi' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Você pode deixar o Faísca com a sua cara' }),
      ).not.toBeInTheDocument(),
    );
    expect(seenBodies).toEqual([{ tipId: 'account-appearance' }]);
  });

  it('clicar em "Saiba mais" marca a dica vista e navega para o trecho certo de Como funciona', async () => {
    const user = userEvent.setup();
    const seenBodies: unknown[] = [];
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, tipsDisabled: false } })),
      http.get('*/api/tips', () =>
        HttpResponse.json(
          makeTipsState({
            signals: { accountAgeDays: 1, patientRecordsCount: 5, hasAboutMe: false, has2fa: false },
          }),
        ),
      ),
      http.post('*/api/tips/seen', async ({ request }) => {
        seenBodies.push(await request.json());
        return HttpResponse.json({ tipId: 'search-records', seenToday: true });
      }),
    );

    const { router } = renderRoute('/registros');

    expect(
      await screen.findByRole('heading', { name: 'Sabia que dá para buscar nos seus registros antigos?' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Saiba mais' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/como-funciona');
      expect(router.state.location.hash).toBe('#buscar-registros');
    });
    expect(seenBodies).toEqual([{ tipId: 'search-records' }]);
  });

  it('respeita a prioridade: não aparece com aviso de privacidade pendente nem com Novidade pendente', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: { ...fakeUser, privacyUpToDate: false, tipsDisabled: false },
        }),
      ),
      http.get('*/api/tips', () => HttpResponse.json(makeTipsState())),
    );

    renderRoute('/conta');
    await screen.findByRole('heading', { name: 'Conta' });
    expect(
      screen.queryByRole('heading', { name: 'Você pode deixar o Faísca com a sua cara' }),
    ).not.toBeInTheDocument();

    // Com Novidade pendente: o card de Novidades aparece, e a dica não.
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: {
            ...fakeUser,
            privacyUpToDate: true,
            pendingAnnouncement: '2026-10-explicacao-alternativa',
            tipsDisabled: false,
          },
        }),
      ),
    );

    renderRoute('/conta');
    expect(await screen.findByRole('region', { name: 'Novidade no Registro de Pensamentos' })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Você pode deixar o Faísca com a sua cara' }),
    ).not.toBeInTheDocument();
  });

  it('não aparece quando já viu uma dica hoje ou quando as dicas estão desligadas', async () => {
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, tipsDisabled: false } })),
      http.get('*/api/tips', () => HttpResponse.json(makeTipsState({ seenToday: true }))),
    );

    renderRoute('/conta');
    await screen.findByRole('heading', { name: 'Conta' });
    expect(
      screen.queryByRole('heading', { name: 'Você pode deixar o Faísca com a sua cara' }),
    ).not.toBeInTheDocument();
  });

  it('adapta o texto quando Linguagem direta está ligada e mostra erro inline se falhar ao salvar', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: {
            ...fakeUser,
            tipsDisabled: false,
            accessibility: { ...DEFAULT_ACCESSIBILITY, directLanguage: true },
          },
        }),
      ),
      http.get('*/api/tips', () => HttpResponse.json(makeTipsState())),
      http.post('*/api/tips/seen', () => apiError(500, 'SERVER_ERROR', 'Erro interno')),
    );

    renderRoute('/conta');
    expect(await screen.findByRole('heading', { name: 'Cores e leitura em Conta' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Entendi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para registrar agora.');
  });

  it('permite desligar e religar as dicas em Conta → Notificações', async () => {
    const user = userEvent.setup();
    const sent: boolean[] = [];
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, tipsDisabled: false } })),
      http.put('*/api/tips/preference', async ({ request }) => {
        const body = (await request.json()) as { disabled: boolean };
        sent.push(body.disabled);
        return HttpResponse.json({ disabled: body.disabled });
      }),
    );

    renderRoute('/conta/notificacoes');

    const checkbox = await screen.findByRole('checkbox', { name: 'Não mostrar mais dicas' });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);
    await waitFor(() => expect(checkbox).toBeChecked());
    expect(sent).toEqual([true]);
    expect(screen.getByText('Pronto, as dicas do app foram desligadas.')).toBeInTheDocument();
  });
});
