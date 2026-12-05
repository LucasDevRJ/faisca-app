import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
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
    expect(screen.getByRole('dialog', { name: 'Faísquinha' })).toHaveAccessibleDescription(/guia do Faísca/);
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
    expect(screen.getByRole('log')).toHaveTextContent(/explicar o que é o Faísca, para que ele serve e o que dá para fazer no app/);
    expect(screen.getByRole('log')).toHaveTextContent(/tiro dúvidas sobre como usar as funções, com base no guia/);
    expect(screen.getByRole('link', { name: /Aviso de privacidade.*abre em outra aba/ })).toHaveAttribute('target', '_blank');
    // O limite diário continua no servidor, mas sai do aviso do painel (DEC-151).
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/perguntas por dia/);
    // A região viva fica no DOM mesmo vazia, para o aviso dos 500 caracteres ser anunciado.
    expect(within(screen.getByRole('dialog')).getByRole('status')).toBeEmptyDOMElement();
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(open).toHaveAttribute('aria-expanded', 'false');
  });

  it('pede confirmação por envio e mostra as fontes com links internos', async () => {
    const user = userEvent.setup();
    const received: unknown[] = [];
    server.use(http.post('*/api/help/ask', async ({ request }) => {
      received.push(await request.json());
      return HttpResponse.json({ answer: 'Use Ligar a outro registro.', sources: [{ title: 'Ligar registros', href: '/como-funciona#ligar-registros' }], guideVersion: 'ficticia' });
    }));
    const { router } = renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Abrir ajuda com IA' }));
    const send = screen.getByRole('button', { name: 'Autorizar e enviar' });
    const input = screen.getByRole('textbox');
    expect(send).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Limpar conversa' })).not.toBeInTheDocument();
    const themes = screen.getByRole('group', { name: 'Sobre o que é a sua dúvida?' });
    expect(within(themes).getByRole('button', { name: 'Conhecer o Faísca' })).toHaveAttribute('aria-pressed', 'true');
    for (const [theme, questions] of [
      ['Conhecer o Faísca', ['O que é o Faísca?', 'Como o Faísca me ajuda na terapia?', 'O que posso fazer no app?']],
      ['Registrar', ['Como registro um pensamento?', 'Como planejo uma atividade?', 'Como fica um registro de Tensão preenchido?']],
      ['Consultas e profissional', ['Como funciona o ciclo da consulta?', 'Como marco um assunto para a próxima sessão?', 'Como escolho o que minha profissional vê?']],
      ['Conta e celular', ['Como instalo no celular?', 'Esqueci minha senha', 'Como ativo a verificação em duas etapas?']],
      ['Organizar', ['Como busco um registro antigo?', 'Como uso Meus Planos?', 'Como ligo dois registros?']],
    ] as const) {
      await user.click(within(themes).getByRole('button', { name: theme }));
      expect(within(themes).getByRole('button', { name: theme })).toHaveAttribute('aria-pressed', 'true');
      const group = screen.getByRole('group', { name: theme });
      expect(within(group).getAllByRole('button')).toHaveLength(3);
      expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
      if (theme !== 'Organizar') expect(screen.queryByRole('button', { name: 'Como ligo dois registros?' })).not.toBeInTheDocument();
      for (const question of questions) {
        await user.click(within(group).getByRole('button', { name: question }));
        expect(input).toHaveValue(question);
        expect(input).toHaveFocus();
      }
    }
    expect(received).toHaveLength(0);
    await user.click(send);
    expect(await screen.findByText('Use Ligar a outro registro.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Sobre o que é a sua dúvida?' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Organizar' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Fontes da resposta' })).toHaveTextContent('Ligar registros');
    expect(send).toBeDisabled();
    await user.type(input, 'Como ligar novamente?');
    expect(screen.getByRole('log')).toHaveTextContent('Como ligo dois registros?');
    expect(received).toHaveLength(1);
    await user.click(send);
    await waitFor(() => expect(screen.getAllByRole('navigation', { name: 'Fontes da resposta' })).toHaveLength(2));
    expect(received).toEqual([
      { question: 'Como ligo dois registros?', accepted: true, consentVersion: 'help-2026-11-27' },
      { question: 'Como ligar novamente?', accepted: true, consentVersion: 'help-2026-11-27' },
    ]);
    const [source] = screen.getAllByRole('navigation', { name: 'Fontes da resposta' });
    if (!source) throw new Error('A primeira resposta ficou sem fontes.');
    await user.click(within(source).getByRole('link', { name: 'Ligar registros' }));
    expect(router.state.location).toMatchObject({ pathname: '/como-funciona', hash: '#ligar-registros' });
    expect(screen.getByRole('heading', { name: 'Ligar registros' })).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Abrir ajuda com IA' }));
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(screen.getByRole('log')).not.toHaveTextContent('Como ligar novamente?');
    await user.type(screen.getByRole('textbox'), 'Como ligar novamente?');
    await user.click(screen.getByRole('button', { name: 'Autorizar e enviar' }));
    const sources = await screen.findByRole('navigation', { name: 'Fontes da resposta' });
    await user.click(within(sources).getByRole('link', { name: 'Ligar registros' }));
    expect(screen.getByRole('heading', { name: 'Ligar registros' })).toHaveFocus();
  });
  it('explica o erro de limite e preserva acesso ao guia', async () => {
    const user = userEvent.setup();
    server.use(http.post('*/api/help/ask', () => HttpResponse.json({ error: { code: 'HELP_DAILY_LIMIT', message: 'Por hoje, foram as 10 perguntas. Amanhã a gente continua! Enquanto isso, o guia Como funciona fica aberto para você.' } }, { status: 429 })));
    renderRoute('/como-funciona');
    await user.click(await screen.findByRole('button', { name: 'Abrir ajuda com IA' }));
    await user.type(screen.getByRole('textbox', { name: 'Sua dúvida sobre o aplicativo' }), 'Como usar?');
    await user.click(screen.getByRole('button', { name: 'Autorizar e enviar' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Por hoje, foram as 10 perguntas. Amanhã a gente continua! Enquanto isso, o guia Como funciona fica aberto para você.'));
    await user.click(screen.getByRole('button', { name: 'Conta e celular' }));
    expect(screen.getByRole('button', { name: 'Esqueci minha senha' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar conversa' }));
    expect(screen.getByRole('log')).not.toHaveTextContent('Como usar?');
    expect(screen.queryByRole('button', { name: 'Esqueci minha senha' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conhecer o Faísca' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.getByRole('heading', { name: 'Vínculo e privacidade' })).toBeInTheDocument();
  });
  it('mostra que está procurando no guia enquanto a resposta não chega', async () => {
    const user = userEvent.setup();
    let reply: () => void = () => {};
    server.use(http.post('*/api/help/ask', () => new Promise<Response>((resolve) => {
      reply = () => resolve(HttpResponse.json({ answer: 'Achei isto no guia:\n\nResposta fictícia.', sources: [], guideVersion: 'ficticia' }));
    })));
    renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Abrir ajuda com IA' }));
    await user.type(screen.getByRole('textbox'), 'Como usar?');
    await user.click(screen.getByRole('button', { name: 'Autorizar e enviar' }));
    expect(await screen.findByText('Procurando no guia…')).toBeInTheDocument();
    act(() => reply());
    expect(await screen.findByText(/Resposta fictícia/)).toBeInTheDocument();
    expect(screen.queryByText('Procurando no guia…')).not.toBeInTheDocument();
  });
  it('avisa e bloqueia o envio de pergunta com mais de 500 caracteres', async () => {
    renderRoute('/registros');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Abrir ajuda com IA' }));
    const input = screen.getByRole('textbox', { name: 'Sua dúvida sobre o aplicativo' });
    act(() => { fireEvent.change(input, { target: { value: 'a'.repeat(501) } }); });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('A pergunta pode ter até 500 caracteres.');
    expect(input).toHaveAccessibleDescription(/até 500 caracteres/);
    expect(screen.getByRole('button', { name: 'Autorizar e enviar' })).toBeDisabled();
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
    expect(screen.getByRole('button', { name: 'Autorizar e enviar' })).toBeDisabled();
  });
});
