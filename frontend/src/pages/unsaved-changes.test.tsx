import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '../test/render';
import { apiError, fakeTensionEpisode, fakeUser, loggedIn, server } from '../test/server';

// A pergunta antes de sair de um registro não salvo (DEC-190). Dados fictícios (regra 5).
beforeEach(() => {
  server.use(loggedIn);
});

const question = () => screen.findByRole('dialog', { name: 'Sair sem salvar?' });
const noQuestion = () => expect(screen.queryByRole('dialog', { name: 'Sair sem salvar?' })).not.toBeInTheDocument();
const situation = () => screen.findByRole('textbox', { name: 'O que estava acontecendo?' });

// O navegador só avisa ao fechar a aba quando alguém cancela o evento.
function closingTabAsks() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('sair de um registro sem salvar', () => {
  it('nada preenchido: Cancelar sai direto', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/tensao/novo');
    await situation();
    expect(closingTabAsks()).toBe(false);

    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/tensao'));
    noQuestion();
  });

  it('preenchido: Cancelar pergunta; continuar mantém o texto, e sair vai para onde a pessoa queria', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/tensao/novo');
    fireEvent.change(await situation(), { target: { value: 'Fila do mercado' } });
    expect(closingTabAsks()).toBe(true);

    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    const dialog = await question();
    expect(within(dialog).getByText('O que você preencheu ainda não foi guardado. Se sair agora, vai se perder.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continuar preenchendo' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Continuar preenchendo' }));
    noQuestion();
    expect(router.state.location.pathname).toBe('/tensao/novo');
    expect(await situation()).toHaveValue('Fila do mercado');
    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveFocus();

    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    await user.click(within(await question()).getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/tensao'));
    noQuestion();
    expect(closingTabAsks()).toBe(false);
  });

  it('escrever e apagar tudo volta a sair direto', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/tensao/novo');
    fireEvent.change(await situation(), { target: { value: 'Fila' } });
    fireEvent.change(await situation(), { target: { value: '  ' } });
    await user.click(screen.getByRole('link', { name: /‹ Episódios de tensão/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/tensao'));
    noQuestion();
  });

  it('o "‹ Voltar", o menu e o Voltar do navegador também perguntam', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/tensao');
    await screen.findByRole('navigation', { name: 'Registros' });
    await act(() => router.navigate('/tensao/novo'));
    fireEvent.change(await situation(), { target: { value: 'Fila do mercado' } });

    for (const leave of [
      () => user.click(screen.getByRole('link', { name: /‹ Episódios de tensão/ })),
      () => user.click(screen.getByRole('link', { name: 'Conta' })),
      () => act(() => router.navigate(-1)),
    ]) {
      await leave();
      await user.click(within(await question()).getByRole('button', { name: 'Continuar preenchendo' }));
      noQuestion();
      expect(router.state.location.pathname).toBe('/tensao/novo');
    }
    expect(await situation()).toHaveValue('Fila do mercado');

    await act(() => router.navigate(-1));
    await user.click(within(await question()).getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/tensao'));
  });

  it('"Sair" da conta pergunta antes de encerrar a sessão', async () => {
    let logouts = 0;
    server.use(http.post('*/api/auth/logout', () => {
      logouts += 1;
      server.use(http.get('*/api/auth/me', () => apiError(401, 'UNAUTHENTICATED', 'Entre de novo.')));
      return new HttpResponse(null, { status: 204 });
    }));
    const user = userEvent.setup();
    const { router } = renderRoute('/tensao/novo');
    fireEvent.change(await situation(), { target: { value: 'Fila do mercado' } });

    await user.click(screen.getByRole('button', { name: 'Sair' }));
    await user.click(within(await question()).getByRole('button', { name: 'Continuar preenchendo' }));
    expect(logouts).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Sair' }));
    await user.click(within(await question()).getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    expect(logouts).toBe(1);
    noQuestion();
  });

  it('a sessão terminou: vai para a tela de entrar sem perguntar', async () => {
    const { router, queryClient } = renderRoute('/tensao/novo');
    fireEvent.change(await situation(), { target: { value: 'Fila do mercado' } });
    server.use(http.get('*/api/auth/me', () => apiError(401, 'UNAUTHENTICATED', 'Entre de novo.')));
    await act(async () => queryClient.setQueryData(['session'], null));
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    noQuestion();
  });

  it('com Linguagem direta, os textos são literais', async () => {
    server.use(http.get('*/api/auth/me', () =>
      HttpResponse.json({ user: { ...fakeUser, accessibility: { ...fakeUser.accessibility, directLanguage: true } } })));
    const user = userEvent.setup();
    renderRoute('/tensao/novo');
    fireEvent.change(await situation(), { target: { value: 'Fila do mercado' } });
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    const dialog = await question();
    expect(within(dialog).getByText('As mudanças não foram salvas. Se você sair, elas serão perdidas.')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('button').map((button) => button.textContent)).toEqual(['Voltar ao formulário', 'Sair sem salvar']);
  });
});

describe('edição', () => {
  const episode = fakeTensionEpisode({ situation: 'Reunião' });
  beforeEach(() => {
    server.use(
      http.get('*/api/tension-episodes/:id', () => HttpResponse.json({ tensionEpisode: { ...episode, editable: true } })),
      http.patch('*/api/tension-episodes/:id', () => HttpResponse.json({ tensionEpisode: { ...episode, editable: true } })),
    );
  });

  it('sem mudança sai direto; com mudança pergunta', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(`/tensao/${episode.id}/editar`);
    expect(await situation()).toHaveValue('Reunião');
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/tensao'));

    await act(() => router.navigate(`/tensao/${episode.id}/editar`));
    fireEvent.change(await situation(), { target: { value: 'Reunião longa' } });
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    expect(await question()).toBeInTheDocument();
  });

  it('salvar nunca pergunta', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(`/tensao/${episode.id}/editar`);
    fireEvent.change(await situation(), { target: { value: 'Reunião longa' } });
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/tensao'));
    expect(await screen.findByText('Alterações salvas.')).toBeInTheDocument();
    noQuestion();
  });
});

describe('os outros formulários de registro', () => {
  it.each([
    ['/acao/nova', 'O que você vai fazer?', '/acao'],
    ['/pensamentos/novo', 'Situação', '/pensamentos'],
    ['/planos/novo', 'Nome do plano', '/planos'],
  ])('%s pergunta depois de preenchido', async (path, field, back) => {
    const user = userEvent.setup();
    const { router } = renderRoute(path);
    fireEvent.change(await screen.findByRole('textbox', { name: field }), { target: { value: 'Texto fictício' } });
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    await user.click(within(await question()).getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(back));
  });

  it('Pensamentos: marcar e desmarcar uma emoção não conta; um link incompleto conta', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/pensamentos/novo');
    const fear = await screen.findByRole('checkbox', { name: 'Medo' });
    await user.click(fear);
    expect(closingTabAsks()).toBe(true);
    await user.click(fear);
    expect(closingTabAsks()).toBe(false);

    fireEvent.change(screen.getAllByRole('textbox', { name: /link/i })[0]!, { target: { value: 'exemplo' } });
    await user.click(screen.getByRole('link', { name: 'Cancelar' }));
    expect(await question()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/pensamentos/novo');
  });
});
