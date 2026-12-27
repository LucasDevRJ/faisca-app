import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { onlineManager } from '@tanstack/react-query';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '../features/auth/auth-api';
import { PENDING_LOGOUT_STORAGE_KEY } from '../features/auth/pending-logout';
import { DEFAULT_ACCESSIBILITY } from '../features/profile/accessibility';
import { renderRoute } from '../test/render';
import { apiError, fakeUser, server } from '../test/server';

const STUCK = 'Ainda não deu para sair';
const NOTICE = 'Pronto, você saiu da conta neste aparelho.';

// API fictícia: `reachable` liga e desliga a rede; `session` é quem está na conta neste aparelho.
let reachable: boolean;
let session: SessionUser | null;
let logouts: number;

const pending = () => localStorage.getItem(PENDING_LOGOUT_STORAGE_KEY);
const stuckScreen = () => screen.findByRole('heading', { name: STUCK });
const loginScreen = () => screen.findByRole('heading', { name: 'Que bom te ver' });
const online = () => act(async () => { window.dispatchEvent(new Event('online')); });

beforeEach(() => {
  reachable = true;
  session = fakeUser;
  logouts = 0;
  server.use(
    http.get('*/api/auth/me', () => {
      if (!reachable) return HttpResponse.error();
      return session ? HttpResponse.json({ user: session }) : apiError(401, 'UNAUTHENTICATED', 'Entre de novo.');
    }),
    http.post('*/api/auth/logout', () => {
      logouts += 1;
      if (!reachable) return HttpResponse.error();
      session = null;
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  onlineManager.setOnline(true);
  localStorage.clear();
});

async function leaveWithoutNetwork(path = '/registros') {
  const user = userEvent.setup();
  const app = renderRoute(path);
  const button = await screen.findByRole('button', { name: 'Sair' });
  reachable = false;
  await user.click(button);
  await stuckScreen();
  return { user, ...app };
}

describe('sair da conta (DEC-198)', () => {
  it('com internet: sai na hora, sem aviso, sem marca e sem guardar a tela em que estava', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/conta');
    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    await loginScreen();
    expect(router.state.location.pathname + router.state.location.search).toBe('/entrar');
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
    expect(pending()).toBeNull();
  });

  it('cobre os registros na hora, antes de a API responder', async () => {
    server.use(http.post('*/api/auth/logout', async () => { await delay('infinite'); }));
    const user = userEvent.setup();
    renderRoute('/registros');
    await screen.findByRole('heading', { name: 'Olá, Ana!' });
    await user.click(screen.getByRole('button', { name: 'Sair' }));

    expect(screen.getByRole('heading', { name: 'Saindo…' })).toHaveFocus();
    expect(screen.queryByRole('heading', { name: 'Olá, Ana!' })).not.toBeInTheDocument();
    // Se o app fechar agora, a saída termina na próxima abertura.
    expect(pending()).toBe('true');
  });

  it('a rede falha: avisa que a conta continua aberta, sem mostrar a tela de entrar', async () => {
    const { queryClient } = await leaveWithoutNetwork();

    expect(screen.getByRole('heading', { name: STUCK })).toHaveFocus();
    expect(screen.getByText(/sua conta continua aberta neste aparelho/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Que bom te ver' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Olá, Ana!' })).not.toBeInTheDocument();
    // Nada da conta fica na memória, só a sessão, e a marca não diz de quem é.
    expect(queryClient.getQueryCache().getAll().filter((query) => query.queryKey[0] !== 'session')).toEqual([]);
    expect(pending()).toBe('true');
  });

  it('em modo avião, o Sair também cobre a tela e avisa', async () => {
    const user = userEvent.setup();
    renderRoute('/registros');
    const button = await screen.findByRole('button', { name: 'Sair' });
    reachable = false;
    act(() => onlineManager.setOnline(false));
    await user.click(button);

    await stuckScreen();
    expect(logouts).toBe(1);
  });

  it('a conexão volta: termina de sair sozinho e avisa, com o foco no aviso', async () => {
    const { router } = await leaveWithoutNetwork('/conta');
    reachable = true;
    await online();

    await loginScreen();
    expect(screen.getByText(NOTICE).closest('[tabindex="-1"]')).toHaveFocus();
    expect(router.state.location.pathname + router.state.location.search).toBe('/entrar');
    expect(pending()).toBeNull();
  });

  it('sem o evento de conexão (Wi-Fi sem internet), tenta de tempos em tempos', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute('/registros');
    const button = await screen.findByRole('button', { name: 'Sair' });
    reachable = false;
    await user.click(button);
    await stuckScreen();

    reachable = true;
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    await loginScreen();
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
  });

  it('o aviso de que a saída falhou é um título novo, para o leitor de tela anunciar', async () => {
    let answer = () => undefined as void;
    server.use(http.post('*/api/auth/logout', async () => {
      await new Promise<void>((resolve) => { answer = resolve; });
      return HttpResponse.error();
    }));
    const user = userEvent.setup();
    renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Sair' }));
    const leaving = screen.getByRole('heading', { name: 'Saindo…' });
    await waitFor(() => { answer(); expect(screen.queryByRole('heading', { name: 'Saindo…' })).not.toBeInTheDocument(); });

    const failed = await stuckScreen();
    expect(failed).toHaveFocus();
    expect(failed).not.toBe(leaving);
  });

  it('ao voltar para o app, tenta de novo', async () => {
    await leaveWithoutNetwork();
    reachable = true;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await loginScreen();
  });

  it('durante a tentativa, um toque a mais não manda outro pedido', async () => {
    const { user } = await leaveWithoutNetwork();
    const before = logouts;
    server.use(http.post('*/api/auth/logout', async () => { logouts += 1; await delay('infinite'); }));
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    const trying = await screen.findByRole('button', { name: 'Tentando…' });
    expect(trying).toHaveAttribute('aria-disabled', 'true');
    await user.click(trying);
    expect(logouts).toBe(before + 1);
  });

  it('"Tentar de novo" diz quando ainda não deu e termina quando dá', async () => {
    const { user } = await leaveWithoutNetwork();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ainda sem resposta.'));

    reachable = true;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await loginScreen();
  });

  it('a API falhou, mas a sessão acabou: vai para a tela de entrar', async () => {
    server.use(http.post('*/api/auth/logout', () => {
      session = null;
      return apiError(500, 'INTERNAL_ERROR', 'Erro.');
    }));
    const user = userEvent.setup();
    renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    await loginScreen();
    expect(pending()).toBeNull();
  });

  it('uma resposta que não é a da API não conta como saída', async () => {
    server.use(http.post('*/api/auth/logout', () => HttpResponse.html('<p>Entre na rede do hotel</p>')));
    const user = userEvent.setup();
    renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    await stuckScreen();
  });

  it('"Voltar para a conta" desiste da saída', async () => {
    const { user } = await leaveWithoutNetwork();
    reachable = true;
    await user.click(screen.getByRole('button', { name: 'Voltar para a conta' }));

    expect(await screen.findByRole('heading', { name: 'Olá, Ana!' })).toBeInTheDocument();
    expect(pending()).toBeNull();
    const before = logouts;
    await online();
    expect(logouts).toBe(before);
    expect(session).not.toBeNull();
  });

  it('com Linguagem direta, os textos são literais', async () => {
    session = { ...fakeUser, accessibility: { ...DEFAULT_ACCESSIBILITY, directLanguage: true } };
    const user = userEvent.setup();
    renderRoute('/registros');
    const button = await screen.findByRole('button', { name: 'Sair' });
    reachable = false;
    await user.click(button);

    expect(await screen.findByRole('heading', { name: 'A saída não foi concluída' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('A nova tentativa não funcionou.'));
  });

  it('o navegador não deixa guardar a marca: a saída continua valendo com o app aberto', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    await leaveWithoutNetwork();
    reachable = true;
    await online();
    await loginScreen();
    expect(session).toBeNull();
  });
});

describe('nada da conta volta depois de sair (DEC-198)', () => {
  it('a API confirmou, mas a sessão ainda vale (cookie renovado no caminho): sai de novo', async () => {
    server.use(http.post('*/api/auth/logout', () => {
      logouts += 1;
      if (logouts > 1) session = null;
      return new HttpResponse(null, { status: 204 });
    }));
    const user = userEvent.setup();
    renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    await loginScreen();
    expect(logouts).toBe(2);
    expect(session).toBeNull();
  });

  it('uma resposta atrasada da conta não reabre a sessão', async () => {
    session = { ...fakeUser, pendingAnnouncement: '2026-10-explicacao-alternativa' };
    server.use(http.post('*/api/auth/announcement-seen', async () => {
      await delay(300);
      return HttpResponse.json({ user: fakeUser });
    }));
    const user = userEvent.setup();
    const { queryClient } = renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Entendi' }));
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    await loginScreen();
    await act(() => new Promise((resolve) => setTimeout(resolve, 450)));

    expect(queryClient.getQueryData(['session'])).toBeNull();
    expect(screen.getByRole('heading', { name: 'Que bom te ver' })).toBeInTheDocument();
  });

  it('entrar limpa o que um salvamento lento de quem saiu deixou na memória', async () => {
    session = null;
    server.use(http.post('*/api/auth/login', () => {
      session = fakeUser;
      return HttpResponse.json({ user: fakeUser });
    }));
    const user = userEvent.setup();
    const { queryClient } = renderRoute('/entrar');
    await user.type(await screen.findByLabelText('E-mail'), 'ana@faisca.test');
    await user.type(screen.getByLabelText('Senha'), 'senha-ficticia-123');
    queryClient.setQueryData(['about-me'], { history: 'Texto fictício de quem saiu' });
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('heading', { name: 'Olá, Ana!' })).toBeInTheDocument();
    expect(queryClient.getQueryData(['about-me'])).toBeUndefined();
  });
});

describe('app aberto com uma saída pendente (DEC-198)', () => {
  beforeEach(() => localStorage.setItem(PENDING_LOGOUT_STORAGE_KEY, 'true'));

  it('com internet: termina a saída sem mostrar a conta', async () => {
    const { router } = renderRoute('/conta');
    expect(screen.getByRole('heading', { name: 'Saindo…' })).toBeInTheDocument();

    await loginScreen();
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe('/entrar');
    expect(session).toBeNull();
    expect(pending()).toBeNull();
  });

  it('uma consulta de sessão atrasada não traz a conta de volta', async () => {
    server.use(http.get('*/api/auth/me', async () => {
      // As consultas feitas antes de a saída valer respondem com a conta, e só depois de ela terminar.
      if (session) {
        await delay(400);
        return HttpResponse.json({ user: fakeUser });
      }
      return apiError(401, 'UNAUTHENTICATED', 'Entre de novo.');
    }));
    const { queryClient } = renderRoute('/registros');
    await loginScreen();
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));

    expect(queryClient.getQueryData(['session'])).toBeNull();
    expect(screen.getByRole('heading', { name: 'Que bom te ver' })).toBeInTheDocument();
  });

  it('sem internet: continua coberto e avisa', async () => {
    reachable = false;
    renderRoute('/registros');
    await stuckScreen();
    expect(pending()).toBe('true');

    // Desistir sem internet: a marca some, e a conta abre quando a conexão voltar.
    await userEvent.setup().click(screen.getByRole('button', { name: 'Voltar para a conta' }));
    expect(await screen.findByRole('heading', { name: 'Não conseguimos abrir o Faísca agora' })).toBeInTheDocument();
    expect(pending()).toBeNull();
  });

  it('numa página pública, termina a saída e continua nela', async () => {
    const { router } = renderRoute('/privacidade');
    expect(await screen.findByRole('heading', { level: 1, name: /privacidade/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/privacidade');
    expect(session).toBeNull();
  });
});

describe('a marca antiga nunca tira da conta quem acabou de entrar (DEC-198)', () => {
  it('outra pessoa entrou em outra aba: esta aba não pede para sair e mostra a conta de agora', async () => {
    await leaveWithoutNetwork();
    const before = logouts;
    // Na outra aba: a saída terminou e outra pessoa entrou, o que apaga a marca.
    localStorage.removeItem(PENDING_LOGOUT_STORAGE_KEY);
    session = { ...fakeUser, id: '00000000-0000-4000-8000-000000000002', name: 'Bia Fictícia' };
    reachable = true;
    await online();

    expect(await screen.findByRole('heading', { name: 'Olá, Bia!' })).toBeInTheDocument();
    expect(logouts).toBe(before);
  });

  it('"Voltar para a conta" confere quem está na conta quando outra aba já resolveu a saída', async () => {
    const { user } = await leaveWithoutNetwork();
    localStorage.removeItem(PENDING_LOGOUT_STORAGE_KEY);
    session = { ...fakeUser, id: '00000000-0000-4000-8000-000000000002', name: 'Bia Fictícia' };
    reachable = true;
    await user.click(screen.getByRole('button', { name: 'Voltar para a conta' }));

    expect(await screen.findByRole('heading', { name: 'Olá, Bia!' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Olá, Ana!' })).not.toBeInTheDocument();
  });

  it('outra pessoa entra em outra aba durante o pedido: não manda sair de novo', async () => {
    server.use(http.post('*/api/auth/logout', () => {
      logouts += 1;
      localStorage.removeItem(PENDING_LOGOUT_STORAGE_KEY);
      session = { ...fakeUser, id: '00000000-0000-4000-8000-000000000002', name: 'Bia Fictícia' };
      return new HttpResponse(null, { status: 204 });
    }));
    const user = userEvent.setup();
    renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    expect(await screen.findByRole('heading', { name: 'Olá, Bia!' })).toBeInTheDocument();
    expect(logouts).toBe(1);
  });

  it('a saída terminou em outra aba: esta vai para a tela de entrar', async () => {
    await leaveWithoutNetwork();
    localStorage.removeItem(PENDING_LOGOUT_STORAGE_KEY);
    session = null;
    reachable = true;
    await online();
    await loginScreen();
  });

  it.each([
    ['com a senha', false],
    ['com a verificação em duas etapas', true],
  ])('entrar %s apaga a marca', async (_name, twoFactor) => {
    session = null;
    server.use(
      http.post('*/api/auth/login', () => {
        if (twoFactor) return HttpResponse.json({ twoFactor: { methods: ['TOTP'], preferred: 'TOTP', emailHint: 'an•••@faisca.test' } });
        session = fakeUser;
        return HttpResponse.json({ user: fakeUser });
      }),
      http.post('*/api/auth/2fa/login/verify', () => {
        session = fakeUser;
        return HttpResponse.json({ user: fakeUser });
      }),
    );
    const user = userEvent.setup();
    renderRoute('/entrar');
    await user.type(await screen.findByLabelText('E-mail'), 'ana@faisca.test');
    await user.type(screen.getByLabelText('Senha'), 'senha-ficticia-123');
    localStorage.setItem(PENDING_LOGOUT_STORAGE_KEY, 'true');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    if (twoFactor) {
      await user.type(await screen.findByLabelText(/código/i), '123456');
      const confirm = screen.queryByRole('button', { name: /confirmar|entrar/i });
      if (confirm) await user.click(confirm);
    }

    expect(await screen.findByRole('heading', { name: 'Olá, Ana!' })).toBeInTheDocument();
    expect(pending()).toBeNull();
  });
});
