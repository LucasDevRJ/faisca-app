import { screen, waitFor, within } from '@testing-library/react';
import { PRIVACY_CHANGE, SHOWN_PRIVACY_VERSION } from '../features/auth/privacy-version';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { renderRoute } from '../test/render';
import { fakeUser, server } from '../test/server';

// Versão do aviso sem área nova (DEC-078): o aceite fica numa faixa, sem bloquear nada. O texto é o da
// versão que este app mostra, com a data, e não um texto fixo (#351, DEC-207).
// Dados fictícios (regra 5).
const outdatedVersion = { ...fakeUser, privacyUpToDate: false };

function sessionWithAccept() {
  let accepted = false;
  server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({ user: accepted ? fakeUser : outdatedVersion })),
    http.post('*/api/auth/accept-privacy', async ({ request }) => {
      // Manda a versão que este app mostra (DEC-105).
      expect(await request.json()).toEqual({ acceptPrivacy: true, privacyVersion: SHOWN_PRIVACY_VERSION });
      accepted = true;
      return HttpResponse.json({ user: fakeUser });
    }),
  );
  return { wasAccepted: () => accepted };
}

describe('faixa com uma área que este app ainda não conhece (DEC-105)', () => {
  it('pede para atualizar o app, sem oferecer o aceite de um texto antigo', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: { ...outdatedVersion, privacyAreas: { ...fakeUser.privacyAreas, areaFuturaFicticia: false } },
        }),
      ),
    );
    renderRoute('/registros');

    expect(await screen.findByText(/Atualize o app para ver o que mudou/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'O aviso de privacidade mudou' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Li e concordo com o aviso de privacidade.' })).not.toBeInTheDocument();
  });
});

describe('faixa do aviso de privacidade sem área nova', () => {
  it('aparece para o paciente, sem bloquear, e some depois do aceite', async () => {
    const { wasAccepted } = sessionWithAccept();
    const user = userEvent.setup();
    renderRoute('/registros');

    const banner = await screen.findByRole('region', { name: 'O aviso de privacidade mudou' });
    expect(banner).toHaveTextContent(`Mudança mais recente, de ${PRIVACY_CHANGE.date}: ${PRIVACY_CHANGE.summary}`);
    expect(banner).toHaveTextContent('Pode haver outras mudanças desde o seu último aceite.');
    expect(banner).not.toHaveTextContent('até duas profissionais');
    expect(within(banner).getByRole('link', { name: 'Ler o aviso completo' })).toHaveAttribute('href', '/privacidade');
    // Nada bloqueado: a tela de registros continua lá.
    expect(screen.getByRole('link', { name: 'Pensamentos' })).toBeInTheDocument();

    // Sem marcar a caixa, não aceita.
    await user.click(within(banner).getByRole('button', { name: 'Aceitar' }));
    expect(within(banner).getByRole('alert')).toHaveTextContent('marque que você leu e concorda');
    expect(within(banner).getByRole('checkbox')).toHaveAccessibleDescription(/marque que você leu e concorda/);
    expect(wasAccepted()).toBe(false);

    await user.click(within(banner).getByRole('checkbox', { name: 'Li e concordo com o aviso de privacidade.' }));
    await user.click(within(banner).getByRole('button', { name: 'Aceitar' }));

    await waitFor(() => expect(screen.queryByRole('region', { name: 'O aviso de privacidade mudou' })).toBeNull());
    expect(wasAccepted()).toBe(true);
  });

  it('aparece também para a terapeuta, em Meus pacientes', async () => {
    sessionWithAccept();
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...outdatedVersion, profiles: { patient: false, therapist: true } } }),
      ),
    );
    renderRoute('/pacientes');

    expect(await screen.findByRole('region', { name: 'O aviso de privacidade mudou' })).toBeInTheDocument();
  });

  it('com o aviso em dia, não aparece', async () => {
    server.use(http.get('*/api/auth/me', () => HttpResponse.json({ user: fakeUser })));
    renderRoute('/registros');

    expect(await screen.findByRole('link', { name: 'Pensamentos' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'O aviso de privacidade mudou' })).toBeNull();
  });
});

// #342: a API já está numa versão do aviso mais nova que a deste app (Railway publicado antes da
// Vercel). O aceite grava a versão mostrada, mas a conta continua desatualizada; antes, a faixa
// ficava parada, sem mensagem nenhuma.
describe('aceite que não deixa a conta em dia (#342)', () => {
  it('avisa que há uma versão mais nova e oferece recarregar, sem ficar em silêncio', async () => {
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: outdatedVersion })),
      http.post('*/api/auth/accept-privacy', () => HttpResponse.json({ user: outdatedVersion })),
    );
    const user = userEvent.setup();
    renderRoute('/registros');

    const banner = await screen.findByRole('region', { name: 'O aviso de privacidade mudou' });
    await user.click(within(banner).getByRole('checkbox', { name: 'Li e concordo com o aviso de privacidade.' }));
    await user.click(within(banner).getByRole('button', { name: 'Aceitar' }));

    const message = await within(banner).findByText(/Seu aceite foi registrado/);
    expect(message).toHaveTextContent('Há uma versão mais nova do aviso');
    // O botão "Aceitar" sumiu: o foco vai para a mensagem.
    await waitFor(() => expect(message).toHaveFocus());
    expect(within(banner).queryByRole('button', { name: 'Aceitar' })).toBeNull();
    // Nada bloqueado: a tela de registros continua lá.
    expect(screen.getByRole('link', { name: 'Pensamentos' })).toBeInTheDocument();

    // "Recarregar a página" recarrega de verdade. O reload do jsdom não é configurável: troca o location.
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...original, reload } });
    try {
      await user.click(within(banner).getByRole('button', { name: 'Recarregar a página' }));
      expect(reload).toHaveBeenCalledOnce();
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original });
    }
  });
});
