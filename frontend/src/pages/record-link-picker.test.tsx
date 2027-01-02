import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Activity } from '../features/activities/activities-api';
import { renderRoute } from '../test/render';
import { fakeActivity, loggedIn, server } from '../test/server';

// Seletor de ligações (#260, DEC-208): 1 semana por vez (sem agenda), filtros, busca, 5 iniciais e "Ver mais".
// "Hoje" fixo: quinta, 24/09/2026.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-24T18:00:00Z'));
  server.use(loggedIn);
});
afterEach(() => vi.useRealTimers());

const THOUGHT = '00000000-0000-4000-9000-000000000091';
const ACTION = '00000000-0000-4000-9000-000000000092';
const LINKED = '00000000-0000-4000-9000-000000000093';

function setup(activities: Activity[]) {
  const candidateCalls: { from: string | null; to: string | null }[] = [];
  const searches: unknown[] = [];
  const posts: unknown[] = [];
  server.use(
    http.get('*/api/activities', ({ request }) => {
      const url = new URL(request.url);
      const from = url.searchParams.get('from')!;
      const to = url.searchParams.get('to')!;
      return HttpResponse.json({ activities: activities.filter((a) => a.activityDate >= from && a.activityDate <= to) });
    }),
    http.get('*/api/record-links/candidates', ({ request }) => {
      const url = new URL(request.url);
      candidateCalls.push({ from: url.searchParams.get('from'), to: url.searchParams.get('to') });
      return HttpResponse.json({ records: [
        { type: 'THOUGHT_RECORD', id: THOUGHT, date: '2026-09-22', title: 'Achei que ia dar tudo errado na reunião' },
        { type: 'ACTION', id: ACTION, date: '2026-09-08', title: 'Caminhar 20 minutos no parque' },
        { type: 'ACTIVITY', id: LINKED, date: '2026-09-21', title: 'Já ligada' },
      ] });
    }),
    http.get('*/api/record-links', () => HttpResponse.json({ links: [{
      id: '00000000-0000-4000-9000-000000000094', kind: 'RELATED',
      source: { type: 'ACTIVITY', id: activities[0]!.id, date: activities[0]!.activityDate, title: activities[0]!.name },
      target: { type: 'ACTIVITY', id: LINKED, date: '2026-09-21', title: 'Já ligada' },
    }] })),
    http.post('*/api/records/search', async ({ request }) => {
      searches.push(await request.json());
      return HttpResponse.json({ results: [{
        id: ACTION, type: 'ACTION', date: '2026-03-02', title: 'Caminhar', titleMatch: null, excerpt: 'Café com a Ana depois do trabalho', excerptField: 'observation',
        matchStart: 0, matchLength: 4, content: {},
      }], page: 1, pageSize: 20, total: 1, hasMore: false });
    }),
    http.post('*/api/record-links', async ({ request }) => {
      posts.push(await request.json());
      return HttpResponse.json({ link: {} }, { status: 201 });
    }),
  );
  return { candidateCalls, searches, posts };
}

async function openPicker(name: string) {
  const user = userEvent.setup();
  renderRoute('/registros');
  const card = await screen.findByRole('article', { name });
  await user.click(within(card).getByRole('button', { name: 'Ligar a outro registro' }));
  return { user, card };
}

describe('seletor de ligações', () => {
  it('mostra 1 semana por vez em cartões, sem os já ligados, e liga o escolhido', async () => {
    const activity = fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' });
    const { candidateCalls, posts } = setup([activity]);
    const { user, card } = await openPicker('Caminhada');

    expect(await within(card).findByText('Semana de 21/09 a 27/09')).toBeInTheDocument();
    expect(candidateCalls).toContainEqual({ from: '2026-09-21', to: '2026-09-27' });
    expect(within(card).queryByText('Já ligada', { selector: 'label *' })).not.toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Semana seguinte' })).toBeDisabled();

    const ligar = within(card).getByRole('button', { name: 'Ligar' });
    expect(ligar).toBeDisabled();
    await user.click(within(card).getByRole('radio', { name: /Achei que ia dar tudo errado/ }));
    await user.click(ligar);
    await waitFor(() => expect(posts).toEqual([{ sourceType: 'ACTIVITY', sourceId: activity.id, targetType: 'THOUGHT_RECORD', targetId: THOUGHT }]));
  });

  it('filtra por tipo e volta 1 semana com a seta', async () => {
    const { candidateCalls } = setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    const { user, card } = await openPicker('Caminhada');
    await within(card).findByRole('radio', { name: /Achei que ia dar/ });

    await user.click(within(card).getByRole('button', { name: 'Ação' }));
    expect(within(card).getByRole('button', { name: 'Ação' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(card).queryByRole('radio', { name: /Achei que ia dar/ })).not.toBeInTheDocument();
    expect(within(card).getByRole('radio', { name: /Caminhar 20 minutos/ })).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Semana anterior' }));
    expect(await within(card).findByText('Semana de 14/09 a 20/09')).toBeInTheDocument();
    expect(candidateCalls).toContainEqual({ from: '2026-09-14', to: '2026-09-20' });
    expect(within(card).getByRole('button', { name: 'Semana seguinte' })).toBeEnabled();
  });

  it('mostra só 5 registros iniciais e expande com "Ver mais", voltando para 5 ao filtrar', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    const manyRecords = Array.from({ length: 7 }, (_, index) => ({
      type: index < 6 ? 'THOUGHT_RECORD' : 'ACTION',
      id: `00000000-0000-4000-9000-00000000010${index}`,
      date: '2026-09-23',
      title: `Registro fictício ${index + 1}`,
    }));
    server.use(
      http.get('*/api/record-links/candidates', () => HttpResponse.json({ records: manyRecords })),
    );
    const { user, card } = await openPicker('Caminhada');

    expect(await within(card).findByRole('radio', { name: /Registro fictício 1/ })).toBeInTheDocument();
    expect(within(card).getAllByRole('radio')).toHaveLength(5);
    expect(within(card).queryByRole('radio', { name: /Registro fictício 6/ })).not.toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Ver mais (2 restantes)' }));
    expect(within(card).getAllByRole('radio')).toHaveLength(7);
    expect(within(card).queryByRole('button', { name: /Ver mais/ })).not.toBeInTheDocument();

    // Trocar filtro de tipo volta o limite para 5.
    await user.click(within(card).getByRole('button', { name: 'Pensamento' }));
    expect(within(card).getAllByRole('radio')).toHaveLength(5);
    expect(within(card).getByRole('button', { name: 'Ver mais (1 restante)' })).toBeInTheDocument();
  });

  it('a busca vai no corpo do POST, nos últimos 12 meses, e mostra o trecho encontrado', async () => {
    const { searches } = setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    const { user, card } = await openPicker('Caminhada');

    await user.type(within(card).getByRole('searchbox', { name: 'Buscar no texto' }), 'café');
    await user.click(within(card).getByRole('button', { name: 'Buscar' }));

    expect(await within(card).findByRole('radio', { name: /Café com a Ana/ })).toBeInTheDocument();
    expect(within(card).getByText('Café', { selector: 'mark' })).toBeInTheDocument();
    // Título e trecho em linhas separadas (#305).
    expect(within(card).getByText('Caminhar')).toBeInTheDocument();
    expect(within(card).getByText(/com a Ana depois do trabalho/)).toHaveClass('text-muted');
    expect(searches[0]).toMatchObject({ term: 'café', from: '2025-09-24', to: '2026-09-24', page: 1 });
    expect((searches[0] as { types: string[] }).types).not.toContain('ABOUT_ME');
    expect(within(card).queryByRole('button', { name: 'Semana anterior' })).not.toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Limpar busca' }));
    expect(await within(card).findByRole('button', { name: 'Semana anterior' })).toBeInTheDocument();
  });

  it('palavra só no título: o cartão mostra o título realçado, sem trecho vazio (#305)', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    server.use(http.post('*/api/records/search', () => HttpResponse.json({ results: [{
      id: THOUGHT, type: 'THOUGHT_RECORD', date: '2026-09-20', title: 'Ninguém vai gostar de mim', titleMatch: { start: 12, length: 6 },
      excerpt: '', excerptField: null, matchStart: 0, matchLength: 0, content: {},
    }], page: 1, pageSize: 20, total: 1, hasMore: false })));
    const { user, card } = await openPicker('Caminhada');

    await user.type(within(card).getByRole('searchbox', { name: 'Buscar no texto' }), 'gostar');
    await user.click(within(card).getByRole('button', { name: 'Buscar' }));

    expect(await within(card).findByRole('radio', { name: /Ninguém vai gostar de mim/ })).toBeInTheDocument();
    expect(within(card).getByText('gostar', { selector: 'mark' })).toBeInTheDocument();
  });

  it('busca sem resultado avisa sem culpa', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    server.use(http.post('*/api/records/search', () => HttpResponse.json({ results: [], page: 1, pageSize: 20, total: 0, hasMore: false })));
    const { user, card } = await openPicker('Caminhada');
    await user.type(within(card).getByRole('searchbox', { name: 'Buscar no texto' }), 'xyz');
    await user.click(within(card).getByRole('button', { name: 'Buscar' }));
    expect(await within(card).findByText('Nada encontrado com essa palavra nos últimos 12 meses.')).toBeInTheDocument();
  });

  it('na busca com muitos resultados, começa com 5 e expande com "Ver mais"', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    const results = Array.from({ length: 7 }, (_, index) => ({
      id: `00000000-0000-4000-9000-00000000020${index}`,
      type: 'ACTION',
      date: '2026-09-20',
      title: `Café número ${index + 1}`,
      titleMatch: { start: 0, length: 4 },
      excerpt: '',
      excerptField: null,
      matchStart: 0,
      matchLength: 0,
      content: {},
    }));
    server.use(http.post('*/api/records/search', () => HttpResponse.json({ results, page: 1, pageSize: 20, total: 7, hasMore: false })));
    const { user, card } = await openPicker('Caminhada');

    await user.type(within(card).getByRole('searchbox', { name: 'Buscar no texto' }), 'café');
    await user.click(within(card).getByRole('button', { name: 'Buscar' }));

    expect(await within(card).findByRole('radio', { name: /Café número 1/ })).toBeInTheDocument();
    expect(within(card).getAllByRole('radio')).toHaveLength(5);
    await user.click(within(card).getByRole('button', { name: 'Ver mais (2 restantes)' }));
    expect(within(card).getAllByRole('radio')).toHaveLength(7);
  });

  it('na busca com mais páginas no servidor, mostra "Ver mais" sem contagem e pede a página 2 ao expandir', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    const pagesRequested: number[] = [];
    const makeResults = (offset: number, count: number) => Array.from({ length: count }, (_, index) => ({
      id: `00000000-0000-4000-9000-0000000003${String(offset + index).padStart(2, '0')}`,
      type: 'ACTION',
      date: '2026-09-20',
      title: `Reunião fictícia ${offset + index + 1}`,
      titleMatch: { start: 0, length: 7 },
      excerpt: '',
      excerptField: null,
      matchStart: 0,
      matchLength: 0,
      content: {},
    }));
    server.use(http.post('*/api/records/search', async ({ request }) => {
      const body = await request.json() as { page: number };
      pagesRequested.push(body.page);
      if (body.page === 1) {
        return HttpResponse.json({ results: makeResults(0, 6), page: 1, pageSize: 20, total: 9, hasMore: true });
      }
      return HttpResponse.json({ results: makeResults(6, 3), page: 2, pageSize: 20, total: 9, hasMore: false });
    }));
    const { user, card } = await openPicker('Caminhada');

    await user.type(within(card).getByRole('searchbox', { name: 'Buscar no texto' }), 'reunião');
    await user.click(within(card).getByRole('button', { name: 'Buscar' }));

    expect(await within(card).findByRole('radio', { name: /Reunião fictícia 1/ })).toBeInTheDocument();
    expect(within(card).getAllByRole('radio')).toHaveLength(5);
    const more = within(card).getByRole('button', { name: 'Ver mais' });
    await user.click(more);

    expect(await within(card).findByRole('radio', { name: /Reunião fictícia 9/ })).toBeInTheDocument();
    expect(within(card).getAllByRole('radio')).toHaveLength(9);
    expect(pagesRequested).toContain(2);
    expect(within(card).queryByRole('button', { name: /Ver mais/ })).not.toBeInTheDocument();
  });

  it('o foco entra no seletor ao abrir e volta ao botão ao cancelar ou ligar', async () => {
    const activity = fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' });
    setup([activity]);
    const { user, card } = await openPicker('Caminhada');
    expect(within(card).getByRole('button', { name: 'Todos' })).toHaveFocus();

    await user.click(within(card).getByRole('button', { name: 'Cancelar' }));
    expect(within(card).getByRole('button', { name: 'Ligar a outro registro' })).toHaveFocus();

    await user.click(within(card).getByRole('button', { name: 'Ligar a outro registro' }));
    await user.click(await within(card).findByRole('radio', { name: /Achei que ia dar/ }));
    await user.click(within(card).getByRole('button', { name: 'Ligar' }));
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Ligar a outro registro' })).toHaveFocus());
  });

  it('"Ir para uma data" leva a janela até a semana daquele dia', async () => {
    const { candidateCalls } = setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    const { user, card } = await openPicker('Caminhada');
    await within(card).findByText('Semana de 21/09 a 27/09');

    await user.type(within(card).getByLabelText('Ir para uma data'), '2026-06-10');
    await user.click(within(card).getByRole('button', { name: 'Ir' }));
    expect(await within(card).findByText('Semana de 08/06 a 14/06')).toBeInTheDocument();
    expect(candidateCalls).toContainEqual({ from: '2026-06-08', to: '2026-06-14' });
  });

  it('erro ao buscar os registros: avisa e não quebra a tela', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    server.use(http.get('*/api/record-links/candidates', () => HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status: 500 })));
    const { card } = await openPicker('Caminhada');
    expect(await within(card).findByRole('alert')).toHaveTextContent('Não foi possível buscar outros registros.');
    expect(within(card).getByRole('button', { name: 'Cancelar' })).toBeEnabled();
  });

  it('ler completo na navegação busca sob demanda sem marcar o rádio e permite recolher (DEC-210)', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    const previewCalls: { type: string | null; id: string | null }[] = [];
    server.use(http.get('*/api/record-links/preview', ({ request }) => {
      const url = new URL(request.url);
      previewCalls.push({ type: url.searchParams.get('recordType'), id: url.searchParams.get('recordId') });
      return HttpResponse.json({
        record: {
          type: 'THOUGHT_RECORD',
          id: THOUGHT,
          date: '2026-09-22',
          title: 'Achei que ia dar tudo errado na reunião',
          content: {
            situation: 'Apresentação de terça-feira com a equipe.',
            automaticThought: 'Achei que ia dar tudo errado na reunião',
            beliefLevel: 7,
            emotions: [{ emotion: 'ANSIEDADE', label: null, intensity: 8, intensityAfter: 4 }],
          },
        },
      });
    }));

    const { user, card } = await openPicker('Caminhada');
    const thoughtRadio = await within(card).findByRole('radio', { name: /Achei que ia dar tudo errado/ });
    const toggle = within(card).getByRole('button', { name: 'Ler completo: Pensamento de 22/09/2026' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    expect(await within(card).findByText('Apresentação de terça-feira com a equipe.')).toBeInTheDocument();
    expect(within(card).getByText('Ansiedade · intensidade 8 · depois 4')).toBeInTheDocument();
    expect(previewCalls).toEqual([{ type: 'THOUGHT_RECORD', id: THOUGHT }]);
    // Ler o registro não seleciona o rádio nem habilita "Ligar".
    expect(thoughtRadio).not.toBeChecked();
    expect(within(card).getByRole('button', { name: 'Ligar' })).toBeDisabled();

    const hide = within(card).getByRole('button', { name: 'Ocultar detalhes de Pensamento de 22/09/2026' });
    expect(hide).toHaveAttribute('aria-expanded', 'true');
    await user.click(hide);
    expect(within(card).queryByText('Apresentação de terça-feira com a equipe.')).not.toBeInTheDocument();
  });

  it('ler completo na busca usa o conteúdo já carregado sem chamar /record-links/preview', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    let previewCalled = false;
    server.use(
      http.post('*/api/records/search', () => HttpResponse.json({
        results: [{
          id: ACTION,
          type: 'ACTION',
          date: '2026-03-02',
          title: 'Caminhar',
          titleMatch: null,
          excerpt: 'Café com a Ana depois do trabalho',
          excerptField: 'observation',
          matchStart: 0,
          matchLength: 4,
          content: {
            name: 'Caminhar',
            status: 'AVALIADA',
            observation: 'Café com a Ana depois do trabalho e conversa leve.',
          },
        }],
        page: 1,
        pageSize: 20,
        total: 1,
        hasMore: false,
      })),
      http.get('*/api/record-links/preview', () => {
        previewCalled = true;
        return HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status: 500 });
      }),
    );

    const { user, card } = await openPicker('Caminhada');
    await user.type(within(card).getByRole('searchbox', { name: 'Buscar no texto' }), 'café');
    await user.click(within(card).getByRole('button', { name: 'Buscar' }));
    await within(card).findByRole('radio', { name: /Café com a Ana/ });

    await user.click(within(card).getByRole('button', { name: 'Ler completo: Ação de 02/03/2026' }));
    expect(within(card).getByText('Café com a Ana depois do trabalho e conversa leve.')).toBeInTheDocument();
    expect(within(card).getByText('Avaliada')).toBeInTheDocument();
    expect(previewCalled).toBe(false);
  });

  it('ler completo com erro na API permite tentar novamente e trata registro sem detalhes', async () => {
    setup([fakeActivity({ name: 'Caminhada', activityDate: '2026-09-24' })]);
    let attempts = 0;
    server.use(http.get('*/api/record-links/preview', () => {
      attempts += 1;
      if (attempts === 1) {
        return HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status: 500 });
      }
      return HttpResponse.json({
        record: { type: 'ACTION', id: ACTION, date: '2026-09-08', title: 'Caminhar 20 minutos no parque', content: {} },
      });
    }));

    const { user, card } = await openPicker('Caminhada');
    await within(card).findByRole('radio', { name: /Caminhar 20 minutos/ });
    await user.click(within(card).getByRole('button', { name: 'Ler completo: Ação de 08/09/2026' }));

    expect(await within(card).findByRole('alert')).toHaveTextContent('Não foi possível carregar os detalhes deste registro.');
    await user.click(within(card).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(card).findByText('Sem outros detalhes preenchidos neste registro.')).toBeInTheDocument();
  });
});
