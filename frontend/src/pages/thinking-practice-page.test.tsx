import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRACTICE_EXAMPLES, shuffleExamples } from '../features/thinking-practice/practice-examples';
import { THINKING_PATTERNS } from '../features/thinking-practice/thinking-patterns';
import { renderRoute } from '../test/render';
import { fakeUser, loggedIn, server } from '../test/server';

// Treino "Que pensamento é esse?" (#531, DEC-188; #536, DEC-189).
// Com Math.random perto de 1, o sorteio não troca nada: os exemplos vêm na ordem do arquivo.
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
});

afterEach(() => {
  vi.restoreAllMocks();
  server.events.removeAllListeners();
});

function trackWrites() {
  const writes: string[] = [];
  server.events.on('request:start', ({ request }) => {
    if (request.method !== 'GET') writes.push(`${request.method} ${new URL(request.url).pathname}`);
  });
  return writes;
}

async function openPractice() {
  server.use(loggedIn);
  const user = userEvent.setup();
  const view = renderRoute('/praticar');
  expect(await screen.findByRole('heading', { level: 1, name: 'Aprender e praticar' })).toBeInTheDocument();
  return { user, ...view };
}

describe('Praticar (DEC-188)', () => {
  it('sem sessão, manda para a tela de entrar e volta depois', async () => {
    const { router } = renderRoute('/praticar');

    expect(await screen.findByRole('heading', { name: 'Que bom te ver' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe(`?next=${encodeURIComponent('/praticar')}`);
  });

  it('paciente abre pelo menu principal e vê um exemplo por vez, sem contador', async () => {
    server.use(loggedIn);
    const user = userEvent.setup();
    const { router } = renderRoute('/registros');

    await user.click(await screen.findByRole('link', { name: 'Praticar' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Aprender e praticar' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/praticar');
    expect(screen.getByText('Material educativo. Não substitui a terapia.')).toBeInTheDocument();
    expect(screen.getByText(PRACTICE_EXAMPLES[0]!.situation)).toBeInTheDocument();
    // Sem placar nem "1 de 30".
    expect(screen.queryByText(/de 30/)).not.toBeInTheDocument();
    const options = within(screen.getByRole('group', { name: 'Que padrões podem aparecer nesse pensamento?' }));
    for (const pattern of THINKING_PATTERNS) expect(options.getByRole('checkbox', { name: pattern.name })).toBeInTheDocument();
    expect(options.getByRole('checkbox', { name: 'Não tenho certeza' })).toBeInTheDocument();
  });

  it('mostra a explicação em tom neutro, passa para o próximo exemplo e não grava nada', async () => {
    const writes = trackWrites();
    const { user } = await openPractice();

    await user.click(screen.getByRole('checkbox', { name: 'Tudo ou nada' }));
    await user.click(screen.getByRole('checkbox', { name: 'Leitura mental' }));
    await user.click(screen.getByRole('button', { name: 'Ver explicação' }));

    const explanation = screen.getByRole('heading', { name: 'Explicação' });
    await waitFor(() => expect(explanation).toHaveFocus());
    expect(screen.getByText('Você marcou: Tudo ou nada e Leitura mental.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Padrões que aparecem' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Também faz sentido' })).toBeInTheDocument();
    expect(screen.getByText('Filtro mental')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Para pensar' })).toBeInTheDocument();
    expect(screen.queryByText(/acertou|errou|correto|incorreto/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mais um exemplo' }));

    expect(screen.getByText(PRACTICE_EXAMPLES[1]!.situation)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Que pensamento é esse?' })).toHaveFocus());
    expect(screen.getByRole('checkbox', { name: 'Tudo ou nada' })).not.toBeChecked();
    expect(writes).toEqual([]);
    // Nada fica guardado no aparelho (DEC-188).
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('"Não tenho certeza" desmarca os padrões e acolhe a dúvida; preocupação que faz sentido não vira padrão', async () => {
    const { user } = await openPractice();

    await user.click(screen.getByRole('checkbox', { name: 'Rótulo' }));
    await user.click(screen.getByRole('checkbox', { name: 'Não tenho certeza' }));
    expect(screen.getByRole('checkbox', { name: 'Rótulo' })).not.toBeChecked();

    // Vai até o exemplo do exame (4º da lista), que não tem padrão forte.
    for (let i = 0; i < 3; i += 1) {
      await user.click(screen.getByRole('button', { name: 'Ver explicação' }));
      await user.click(screen.getByRole('button', { name: 'Mais um exemplo' }));
    }
    expect(screen.getByText(PRACTICE_EXAMPLES[3]!.situation)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Não tenho certeza' }));
    await user.click(screen.getByRole('button', { name: 'Ver explicação' }));

    expect(screen.getByText(/Tudo bem não ter certeza/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nem todo pensamento difícil é um padrão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Padrões que aparecem' })).not.toBeInTheDocument();
  });

  it('em preocupação que faz sentido, o que foi marcado só é explicado, sem dizer que aparece', async () => {
    const { user } = await openPractice();
    for (let i = 0; i < 3; i += 1) {
      await user.click(screen.getByRole('button', { name: 'Ver explicação' }));
      await user.click(screen.getByRole('button', { name: 'Mais um exemplo' }));
    }

    await user.click(screen.getByRole('checkbox', { name: 'Rótulo' }));
    await user.click(screen.getByRole('checkbox', { name: 'Catastrofização' }));
    await user.click(screen.getByRole('button', { name: 'Ver explicação' }));

    expect(screen.getByText('Estes são os padrões que você marcou.')).toBeInTheDocument();
    expect(screen.queryByText(/aparecem pouco/)).not.toBeInTheDocument();
  });

  it('o que foi marcado fora da explicação ganha a definição, sem julgamento', async () => {
    const { user } = await openPractice();

    // No 1º exemplo, Rótulo e "Deveria" não estão nos principais nem em "Também faz sentido".
    await user.click(screen.getByRole('checkbox', { name: 'Tudo ou nada' }));
    await user.click(screen.getByRole('checkbox', { name: 'Rótulo' }));
    await user.click(screen.getByRole('button', { name: 'Ver explicação' }));
    const extras = screen.getByRole('heading', { name: 'Sobre o que mais você marcou' }).parentElement as HTMLElement;
    expect(within(extras).getByText('Este padrão aparece pouco neste exemplo.')).toBeInTheDocument();
    expect(within(extras).getByText('Rótulo')).toBeInTheDocument();
    expect(within(extras).queryByText('Tudo ou nada')).not.toBeInTheDocument();

    // Marcando só o que a explicação cita, a seção não aparece.
    await user.click(screen.getByRole('button', { name: 'Mais um exemplo' }));
    await user.click(screen.getByRole('checkbox', { name: 'Leitura mental' }));
    await user.click(screen.getByRole('button', { name: 'Ver explicação' }));
    expect(screen.queryByRole('heading', { name: 'Sobre o que mais você marcou' })).not.toBeInTheDocument();
  });

  it('o segundo exemplo do chefe vem colado no primeiro, com o aviso de contraste', async () => {
    const { user } = await openPractice();
    const calm = PRACTICE_EXAMPLES.findIndex((item) => item.id === 'chefe-tranquilo');

    for (let i = 0; i <= calm; i += 1) {
      await user.click(screen.getByRole('button', { name: 'Ver explicação' }));
      await user.click(screen.getByRole('button', { name: 'Mais um exemplo' }));
    }

    expect(screen.getByText('"Vou perder o emprego."')).toBeInTheDocument();
    expect(screen.getByText('Mesma situação, outro pensamento.')).toBeInTheDocument();
  });

  it('"Por hoje é só" pausa; depois de todos os exemplos, oferece ver de novo', async () => {
    const { user } = await openPractice();

    await user.click(screen.getByRole('button', { name: 'Ver explicação' }));
    await user.click(screen.getByRole('button', { name: 'Por hoje é só' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Combinado' })).toHaveFocus());
    expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/');

    await user.click(screen.getByRole('button', { name: 'Mais um exemplo' }));
    // São muitos cliques: fireEvent mantém o teste rápido.
    for (let i = 1; i < PRACTICE_EXAMPLES.length; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Ver explicação' }));
      fireEvent.click(screen.getByRole('button', { name: 'Mais um exemplo' }));
    }

    const done = screen.getByRole('heading', { name: 'Esses foram todos os exemplos por enquanto' });
    await waitFor(() => expect(done).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Ver de novo' }));
    expect(screen.getByRole('heading', { name: 'Que pensamento é esse?' })).toBeInTheDocument();
  });

  it('com Linguagem direta, os textos ficam literais', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, accessibility: { ...fakeUser.accessibility, directLanguage: true } } }),
      ),
    );
    const user = userEvent.setup();
    renderRoute('/praticar');

    expect(await screen.findByText(/Treino com exemplos inventados\. Não tem nota/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver explicação' }));
    expect(screen.getByText(PRACTICE_EXAMPLES[0]!.directExplanation)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pergunta' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Encerrar' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Treino encerrado' })).toHaveFocus());
    expect(screen.getByText('Você pode voltar em Praticar quando quiser.')).toBeInTheDocument();
  });

  it('profissional também tem Praticar no menu e usa o treino', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } }),
      ),
    );
    const user = userEvent.setup();
    renderRoute('/praticar');

    expect(await screen.findByRole('heading', { level: 1, name: 'Aprender e praticar' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Praticar' })).toHaveAttribute('href', '/praticar');
    await user.click(screen.getByRole('button', { name: 'Ver explicação' }));
    expect(screen.getByRole('heading', { name: 'Explicação' })).toBeInTheDocument();
  });

  it('Pensamentos convida para praticar, sem atrapalhar o registro', async () => {
    server.use(loggedIn);
    renderRoute('/pensamentos');

    const invite = (await screen.findByText('Quer praticar com exemplos inventados?')).parentElement as HTMLElement;
    expect(within(invite).getByRole('link', { name: 'Praticar' })).toHaveAttribute('href', '/praticar');
  });
});

describe('sorteio dos exemplos', () => {
  it.each([0, 0.25, 0.5, 0.75, 0.999])('com random=%s, traz cada exemplo uma vez e o par do chefe colado', (value) => {
    const order = shuffleExamples(PRACTICE_EXAMPLES, () => value);

    expect(order).toHaveLength(PRACTICE_EXAMPLES.length);
    expect(new Set(order.map((item) => item.id)).size).toBe(PRACTICE_EXAMPLES.length);
    const calm = order.findIndex((item) => item.id === 'chefe-tranquilo');
    expect(order[calm + 1]?.id).toBe('chefe-demissao');
  });

  it('todo exemplo usa padrões da lista e os de preocupação real têm "Para pensar" próprio', () => {
    const ids = new Set(THINKING_PATTERNS.map((pattern) => pattern.id));
    for (const example of PRACTICE_EXAMPLES) {
      for (const id of [...example.main, ...example.also]) expect(ids.has(id)).toBe(true);
      if (example.main.length === 0) expect(example.question).toBeTruthy();
    }
    expect(PRACTICE_EXAMPLES.filter((example) => example.main.length === 0)).toHaveLength(6);
    expect(PRACTICE_EXAMPLES).toHaveLength(30);
  });
});
