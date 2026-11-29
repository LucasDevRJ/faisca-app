import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../../test/render';
import { fakeUser, loggedIn, server } from '../../test/server';
import { SESSION_QUERY_KEY } from '../auth/use-session';

vi.mock('./help-assistant-api', async (importOriginal) => ({
  ...await importOriginal<typeof import('./help-assistant-api')>(), HELP_ASSISTANT_ENABLED: true,
}));

beforeEach(() => server.use(loggedIn, http.get('*/api/help/csrf', () => HttpResponse.json({ csrfToken: 'token-ficticio' }))));

describe('ajuda sobre o aplicativo', () => {
  it.each(['/registros', '/pacientes'])('abre e fecha o painel na rota %s', async (path) => {
    const user = userEvent.setup();
    if (path === '/pacientes') {
      server.use(http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } })));
    }
    renderRoute(path);
    const open = await screen.findByRole('button', { name: 'Abrir ajuda com IA' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(open);
    expect(open).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Tire uma dúvida sobre o Faísca' })).toHaveAccessibleDescription(/guia do Faísca/);
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(open).toHaveAttribute('aria-expanded', 'false');
  });

  it('pede confirmação por envio e mostra as fontes com links internos', async () => {
    const user = userEvent.setup();
    let received: unknown;
    server.use(http.post('*/api/help/ask', async ({ request }) => {
      received = await request.json();
      return HttpResponse.json({ answer: 'Use Ligar a outro registro.', sources: [{ title: 'Ligar registros', href: '/como-funciona#ligar-registros' }], guideVersion: 'ficticia' });
    }));
    const { router } = renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Abrir ajuda com IA' }));
    const send = await screen.findByRole('button', { name: 'Enviar pergunta' });
    await user.type(screen.getByRole('textbox', { name: 'Sua dúvida sobre o aplicativo' }), 'Como ligar registros?');
    expect(send).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /autorizo enviar esta pergunta/ }));
    await user.type(screen.getByRole('textbox'), ' hoje');
    expect(send).toBeDisabled();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    await user.click(screen.getByRole('checkbox'));
    await user.click(send);
    expect(await screen.findByText('Use Ligar a outro registro.')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Fontes da resposta' })).toHaveTextContent('Ligar registros');
    expect(received).toEqual({ question: 'Como ligar registros? hoje', accepted: true, consentVersion: 'help-2026-11-27' });
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    await user.click(within(screen.getByRole('navigation', { name: 'Fontes da resposta' })).getByRole('link', { name: 'Ligar registros' }));
    expect(router.state.location).toMatchObject({ pathname: '/como-funciona', hash: '#ligar-registros' });
    expect(screen.getByRole('heading', { name: 'Ligar registros' })).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Abrir ajuda com IA' }));
    expect(screen.getByRole('textbox')).toHaveValue('');
    await user.type(screen.getByRole('textbox'), 'Como ligar novamente?');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Enviar pergunta' }));
    const sources = await screen.findByRole('navigation', { name: 'Fontes da resposta' });
    await user.click(within(sources).getByRole('link', { name: 'Ligar registros' }));
    expect(screen.getByRole('heading', { name: 'Ligar registros' })).toHaveFocus();
  });
  it('explica o erro de limite e preserva acesso ao guia', async () => {
    const user = userEvent.setup();
    server.use(http.post('*/api/help/ask', () => HttpResponse.json({ error: { code: 'HELP_DAILY_LIMIT', message: 'O guia continua disponível.' } }, { status: 429 })));
    renderRoute('/como-funciona');
    await user.click(await screen.findByRole('button', { name: 'Abrir ajuda com IA' }));
    await user.type(screen.getByRole('textbox', { name: 'Sua dúvida sobre o aplicativo' }), 'Como usar?');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Enviar pergunta' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('O guia continua disponível.'));
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.getByRole('heading', { name: 'Vínculo e privacidade' })).toBeInTheDocument();
  });
  it('esconde o envio para visitantes', async () => {
    const sessionLoaded = vi.fn();
    server.use(http.get('*/api/auth/me', () => { sessionLoaded(); return HttpResponse.json({ user: null }); }));
    renderRoute('/como-funciona');
    await screen.findByRole('heading', { name: 'Como funciona o Faísca' });
    await waitFor(() => expect(sessionLoaded).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Abrir ajuda com IA' })).not.toBeInTheDocument();
  });
  it('descarta a pergunta ao trocar de conta mantendo o guia aberto', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderRoute('/como-funciona');
    await user.click(await screen.findByRole('button', { name: 'Abrir ajuda com IA' }));
    const input = await screen.findByRole('textbox');
    await user.type(input, 'Pergunta fictícia da primeira conta');
    await act(async () => { queryClient.setQueryData(SESSION_QUERY_KEY, { ...fakeUser, id: '00000000-0000-4000-8000-000000000002' }); });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Abrir ajuda com IA' }));
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });
});
