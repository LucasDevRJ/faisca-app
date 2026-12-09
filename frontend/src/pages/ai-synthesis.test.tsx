import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Synthesis } from '../features/ai-synthesis/ai-synthesis-api';
import type { ListedPatient, PatientLink } from '../features/links/links-api';
import { SHARED_AREAS } from '../features/links/links-api';
import type { PatientSummary } from '../features/therapist/therapist-api';
import { renderRoute } from '../test/render';
import { apiError, fakeAgenda, fakeUser, server } from '../test/server';

// Síntese do período com IA (DEC-152, DEC-157, DEC-158). Dados fictícios (regra 5).
// "Hoje": quinta, 24/09/2026. A funcionalidade fica atrás de VITE_AI_SYNTHESIS_ENABLED; aqui o
// teste liga e desliga a constante pelo módulo, sem mexer no ambiente.
const flag = vi.hoisted(() => ({ on: true }));
vi.mock('../features/auth/privacy-version', async (importOriginal) => {
  const original = await importOriginal<typeof import('../features/auth/privacy-version')>();
  return {
    ...original,
    get AI_SYNTHESIS_SHOWN() {
      return flag.on;
    },
  };
});

const PATIENT_ID = '00000000-0000-4000-8000-00000000000a';
const BASE = `*/api/therapist/patients/${PATIENT_ID}`;
const THOUGHT_ID = '00000000-0000-4000-8000-0000000000f1';
const TENSION_ID = '00000000-0000-4000-8000-0000000000f2';

beforeEach(() => {
  flag.on = true;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-24T18:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

function synthesis(overrides: Partial<Synthesis> = {}): Synthesis {
  return {
    id: '00000000-0000-4000-8000-0000000000e1',
    periodFrom: '2026-09-17',
    periodTo: '2026-09-21',
    status: 'PRONTA',
    generatedAt: '2026-09-21T06:10:00Z',
    base: { from: '2026-08-24', to: '2026-09-21', records: 9, weeks: 4, areas: ['THOUGHT_RECORDS', 'TENSION_EPISODES'] },
    content: {
      sections: [
        {
          key: 'MAIS_APARECE',
          items: [
            {
              kind: 'PADRAO',
              text: 'Pensamentos sobre o trabalho aparecem em <b>quase toda</b> semana.',
              sources: [{ area: 'THOUGHT_RECORDS', id: THOUGHT_ID, date: '2026-09-15' }],
            },
          ],
        },
        { key: 'PERGUNTAS', items: [{ kind: 'PERGUNTA', text: 'O que mudou nas tardes de quarta?', sources: [] }] },
      ],
      sensitive: [],
    },
    ...overrides,
  };
}

describe('psicóloga, na página do paciente', () => {
  function summary(kind: 'PSICOLOGIA' | 'PSIQUIATRIA' = 'PSICOLOGIA'): PatientSummary {
    return {
      patient: { id: PATIENT_ID, name: 'Paula Fictícia', email: 'paula@faisca.test', linkedAt: '2026-09-01T15:00:00.000Z', avatarVersion: null },
      today: '2026-09-24',
      lastAppointment: { date: '2026-09-17', time: '14:00', kind: 'RECORRENTE' },
      nextAppointment: { date: '2026-09-28', time: '14:00', kind: 'RECORRENTE' },
      agendaStatus: 'ATIVA',
      pause: null,
      highlight: { from: '2026-09-21', to: '2026-09-27', reason: 'NEXT_APPOINTMENT' },
      access: { kind, sharedAreas: [...SHARED_AREAS] },
    };
  }

  function listed(aiSynthesis: ListedPatient['aiSynthesis']): ListedPatient {
    return {
      id: PATIENT_ID,
      name: 'Paula Fictícia',
      email: 'paula@faisca.test',
      linkedAt: '2026-09-01T15:00:00.000Z',
      avatarVersion: null,
      unreadCount: 0,
      readReceipts: 'OFF',
      ...(aiSynthesis && { aiSynthesis }),
    };
  }

  // Responde a página do paciente; a síntese responde o que o teste pedir e conta as chamadas.
  function patientApi({
    aiSynthesis = 'ON' as ListedPatient['aiSynthesis'],
    kind = 'PSICOLOGIA' as 'PSICOLOGIA' | 'PSIQUIATRIA',
    syntheses = [synthesis()] as Synthesis[] | 'FORBIDDEN',
  } = {}) {
    const calls: string[] = [];
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } }),
      ),
      http.get('*/api/links/patients', () => HttpResponse.json({ patients: [listed(aiSynthesis)] })),
      http.get(BASE, () => HttpResponse.json(summary(kind))),
      http.get(`${BASE}/activities`, () => HttpResponse.json({ activities: [] })),
      http.get(`${BASE}/appointments`, () => HttpResponse.json(fakeAgenda())),
      http.get(`${BASE}/cycle`, () => HttpResponse.json({ today: '2026-09-24', cycle: null })),
      http.get(`${BASE}/thought-records`, () => HttpResponse.json({ thoughtRecords: [] })),
      http.get(`${BASE}/tension-episodes`, () => HttpResponse.json({ tensionEpisodes: [] })),
      http.get(`${BASE}/actions`, () => HttpResponse.json({ actions: [] })),
      http.get(`${BASE}/tasks`, () => HttpResponse.json({ tasks: [] })),
      http.get(`${BASE}/ai-synthesis`, () => {
        calls.push('ai-synthesis');
        return syntheses === 'FORBIDDEN'
          ? apiError(403, 'FORBIDDEN', 'Você não tem acesso a este recurso.')
          : HttpResponse.json({ syntheses });
      }),
    );
    return calls;
  }

  const path = `/pacientes/${PATIENT_ID}`;

  it('com a síntese liberada: mostra o período, o aviso fixo, as seções e o texto da IA como texto simples', async () => {
    patientApi();
    renderRoute(path);

    const card = await screen.findByRole('region', { name: /Síntese do período/ });
    expect(await within(card).findByText('17/09 a 21/09 · gerada em 21/09, 03:10')).toBeInTheDocument();
    expect(within(card).getByText('Base: 9 registros em 4 semanas · Pensamentos, Tensão')).toBeInTheDocument();
    expect(within(card).getByText(/Não substitui a sua avaliação e não identifica situações de crise/)).toBeInTheDocument();
    // As seis seções sempre aparecem, na ordem; as vazias dizem que há poucos registros.
    expect(within(card).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'O que mais aparece',
      'O que mudou',
      'O que parece ajudar',
      'Hipóteses para avaliar',
      'Perguntas para a sessão',
      'O que não dá para concluir',
    ]);
    expect(within(card).getAllByText('Ainda há poucos registros para dizer algo sobre isso.')).toHaveLength(4);
    // O HTML que vier da IA não vira marcação.
    expect(within(card).getByText('Pensamentos sobre o trabalho aparecem em <b>quase toda</b> semana.')).toBeInTheDocument();
    expect(card.querySelector('b')).toBeNull();
  });

  it('a fonte abre o registro na aba e na semana dele', async () => {
    patientApi();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { router } = renderRoute(path);

    const card = await screen.findByRole('region', { name: /Síntese do período/ });
    await user.click(await within(card).findByRole('button', { name: 'Pensamento · 15/09' }));

    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('aba')).toBe('pensamentos');
    expect(params.get('semana')).toBe('2026-09-14');
  });

  it('fonte de Atividades: abre a semana do registro na visão de atividades', async () => {
    const base = synthesis();
    patientApi({
      syntheses: [
        synthesis({
          content: {
            ...base.content!,
            sections: [
              {
                key: 'AJUDA',
                items: [{ kind: 'PADRAO', text: 'Caminhar parece ajudar.', sources: [{ area: 'ACTIVITIES', id: THOUGHT_ID, date: '2026-09-09' }] }],
              },
            ],
          },
        }),
      ],
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { router } = renderRoute(`${path}?aba=pensamentos`);

    const card = await screen.findByRole('region', { name: /Síntese do período/ });
    const toggle = within(card).getByRole('button', { name: 'Esconder a síntese' });
    expect(toggle).toHaveAttribute('aria-controls', within(card).getByText('Caminhar parece ajudar.').closest('[id]')!.id);
    await user.click(within(card).getByRole('button', { name: 'Atividade · 09/09' }));

    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('aba')).toBeNull();
    expect(params.get('semana')).toBe('2026-09-07');
  });

  it('erro ao carregar: avisa e tenta de novo', async () => {
    patientApi();
    let failing = true;
    server.use(
      http.get(`${BASE}/ai-synthesis`, () =>
        failing ? apiError(500, 'INTERNAL', 'Erro inesperado.') : HttpResponse.json({ syntheses: [synthesis()] }),
      ),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute(path);

    const card = await screen.findByRole('region', { name: /Síntese do período/ });
    expect(await within(card).findByText('Não foi possível carregar a síntese.')).toBeInTheDocument();
    failing = false;
    await user.click(within(card).getByRole('button', { name: 'Tentar de novo' }));
    expect(await within(card).findByText(/Pensamentos sobre o trabalho/)).toBeInTheDocument();
  });

  it('registros delicados: só a frase fixa e os links, sem interpretar', async () => {
    const base = synthesis();
    patientApi({
      syntheses: [
        synthesis({ content: { ...base.content!, sensitive: [{ area: 'TENSION_EPISODES', id: TENSION_ID, date: '2026-09-18' }] } }),
      ],
    });
    renderRoute(path);

    const card = await screen.findByRole('region', { name: /Síntese do período/ });
    expect(await within(card).findByText('Alguns registros deste período pedem a sua leitura direta:')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Tensão · 18/09' })).toBeInTheDocument();
  });

  it('escolhe entre as sínteses guardadas e esconde o corpo quando pedido', async () => {
    patientApi({
      syntheses: [
        synthesis(),
        synthesis({
          id: '00000000-0000-4000-8000-0000000000e2',
          periodFrom: '2026-09-10',
          periodTo: '2026-09-14',
          status: 'BASE_INSUFICIENTE',
          base: null,
          content: null,
        }),
      ],
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute(path);

    const card = await screen.findByRole('region', { name: /Síntese do período/ });
    await user.selectOptions(await within(card).findByLabelText('Período'), '10/09 a 14/09');
    expect(within(card).getByText('Ainda não há base suficiente neste período para uma síntese.')).toBeInTheDocument();

    const toggle = within(card).getByRole('button', { name: 'Esconder a síntese' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle);
    expect(within(card).getByRole('button', { name: 'Ver a síntese' })).toHaveAttribute('aria-expanded', 'false');
    expect(within(card).queryByText('Ainda não há base suficiente neste período para uma síntese.')).not.toBeInTheDocument();
  });

  it('no celular, começa fechada', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    try {
      patientApi();
      renderRoute(path);
      const card = await screen.findByRole('region', { name: /Síntese do período/ });
      expect(await within(card).findByRole('button', { name: 'Ver a síntese' })).toBeInTheDocument();
      expect(within(card).queryByText(/Não substitui a sua avaliação/)).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('síntese que falhou e lista vazia têm o próprio texto', async () => {
    patientApi({ syntheses: [synthesis({ status: 'FALHOU', base: null, content: null, generatedAt: null })] });
    renderRoute(path);
    expect(await screen.findByText('Não foi possível gerar a síntese deste período.')).toBeInTheDocument();
  });

  it('sem nenhuma síntese ainda: diz quando a primeira aparece', async () => {
    patientApi({ syntheses: [] });
    renderRoute(path);
    expect(
      await screen.findByText('A primeira síntese aparece depois da madrugada de segunda-feira, se houver consulta marcada.'),
    ).toBeInTheDocument();
  });

  it('403 (o paciente desligou depois): o cartão some, sem erro', async () => {
    patientApi({ syntheses: 'FORBIDDEN' });
    renderRoute(path);

    expect(await screen.findByRole('heading', { level: 1, name: 'Paula Fictícia' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Carregando a síntese…')).not.toBeInTheDocument());
    expect(screen.queryByRole('region', { name: /Síntese do período/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar a síntese.')).not.toBeInTheDocument();
  });

  // Sem 'ON' na lista, a tela nem pergunta: 403 repetidos contariam no alerta de segurança (DEC-141, DEC-157).
  it.each([
    ['desligada pelo paciente', { aiSynthesis: 'OFF' as const }],
    ['sem o campo (funcionalidade desligada na API)', { aiSynthesis: undefined }],
    ['psiquiatra', { kind: 'PSIQUIATRIA' as const }],
  ])('%s: sem cartão e sem chamada à API', async (_, options) => {
    const calls = patientApi(options);
    renderRoute(path);

    expect(await screen.findByRole('heading', { level: 1, name: 'Paula Fictícia' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Síntese do período/ })).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('com a flag do app desligada: sem cartão, mesmo com ON na lista', async () => {
    flag.on = false;
    const calls = patientApi();
    renderRoute(path);

    expect(await screen.findByRole('heading', { level: 1, name: 'Paula Fictícia' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Síntese do período/ })).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});

describe('paciente, em Conta', () => {
  function link(overrides: Partial<PatientLink> = {}): PatientLink {
    return {
      id: '00000000-0000-4000-8000-0000000000c1',
      method: 'CODE',
      createdAt: '2026-09-01T15:00:00Z',
      seen: true,
      kind: 'PSICOLOGIA',
      sharedAreas: ['THOUGHT_RECORDS'],
      readReceipts: 'OFF',
      aiSynthesis: 'OFF',
      therapist: { name: 'Tereza Fictícia', email: 'tereza@faisca.test', avatarVersion: null, councilNumber: null },
      ...overrides,
    };
  }

  // O vínculo do paciente, guardando os pedidos enviados.
  function linkApi({ initial = link(), consented = true, failWith = null as Response | null } = {}) {
    const writes: unknown[] = [];
    let current = initial;
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({ user: { ...fakeUser, privacyAreas: { ...fakeUser.privacyAreas, aiSynthesis: consented } } }),
      ),
      http.get('*/api/link', () => HttpResponse.json({ links: [current], link: current, invite: null, code: null })),
      http.put('*/api/link/:linkId/ai-synthesis', async ({ request }) => {
        const body = (await request.json()) as { consent: boolean };
        writes.push(body);
        if (failWith) return failWith;
        current = { ...current, aiSynthesis: body.consent ? 'ON' : 'OFF' };
        return HttpResponse.json({ aiSynthesis: current.aiSynthesis });
      }),
    );
    return writes;
  }

  it('liga e desliga por profissional, com o efeito dito na hora', async () => {
    const writes = linkApi();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute('/conta');

    const card = await screen.findByRole('article', { name: 'Tereza Fictícia' });
    expect(within(card).getByRole('link', { name: /^Como funciona/ })).toHaveAttribute('href', '/privacidade#sintese-ia');
    const checkbox = within(card).getByRole('checkbox', { name: 'Permitir a síntese com IA para Tereza' });
    expect(checkbox).not.toBeChecked();
    expect(within(card).getByText('Desligada. Tereza não recebe nenhuma síntese.')).toBeInTheDocument();

    await user.click(checkbox);
    await waitFor(() => expect(writes).toEqual([{ consent: true }]));
    expect(await within(card).findByText('Ligada. Desligar apaga na hora as sínteses que Tereza recebeu.')).toBeInTheDocument();

    await user.click(checkbox);
    await waitFor(() => expect(writes).toEqual([{ consent: true }, { consent: false }]));
    expect(await within(card).findByText('Desligada. Tereza não recebe nenhuma síntese.')).toBeInTheDocument();
  });

  it('sem o aceite do aviso novo, pede para ler e aceitar antes', async () => {
    const writes = linkApi({ consented: false });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute('/conta');

    const card = await screen.findByRole('article', { name: 'Tereza Fictícia' });
    expect(within(card).queryByRole('checkbox', { name: /síntese com IA/ })).not.toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: /Ler e aceitar.*síntese com IA/ }));
    expect(await screen.findByRole('dialog', { name: 'Síntese com IA' })).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('aceite que ficou para trás: a API recusa e a janela do aceite abre', async () => {
    linkApi({ failWith: apiError(403, 'PRIVACY_CONSENT_REQUIRED', 'Aceite o aviso de privacidade.') });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute('/conta');

    const card = await screen.findByRole('article', { name: 'Tereza Fictícia' });
    await user.click(within(card).getByRole('checkbox', { name: 'Permitir a síntese com IA para Tereza' }));
    expect(await screen.findByRole('dialog', { name: 'Síntese com IA' })).toBeInTheDocument();
  });

  it('outro erro da API: mostra a mensagem, sem abrir o aceite', async () => {
    linkApi({ failWith: apiError(429, 'RATE_LIMITED', 'Muitas tentativas. Tente de novo daqui a pouco.') });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute('/conta');

    const card = await screen.findByRole('article', { name: 'Tereza Fictícia' });
    await user.click(within(card).getByRole('checkbox', { name: 'Permitir a síntese com IA para Tereza' }));
    expect(await within(card).findByText('Muitas tentativas. Tente de novo daqui a pouco.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Síntese com IA' })).not.toBeInTheDocument();
  });

  it.each([
    ['psiquiatra', { kind: 'PSIQUIATRIA' as const, aiSynthesis: undefined }],
    ['funcionalidade desligada na API', { aiSynthesis: undefined }],
  ])('%s: sem a opção', async (_, overrides) => {
    linkApi({ initial: link(overrides) });
    renderRoute('/conta');

    const card = await screen.findByRole('article', { name: 'Tereza Fictícia' });
    expect(within(card).queryByRole('heading', { name: /Síntese com IA/ })).not.toBeInTheDocument();
  });

  it('com a flag do app desligada: sem a opção, mesmo com o campo na API', async () => {
    flag.on = false;
    linkApi();
    renderRoute('/conta');

    const card = await screen.findByRole('article', { name: 'Tereza Fictícia' });
    expect(within(card).queryByRole('heading', { name: /Síntese com IA/ })).not.toBeInTheDocument();
  });

  it('Fase 2 (DEC-169): com a síntese ligada, permite escolher ver a versão curta em Meus registros', async () => {
    const received: unknown[] = [];
    let current = link({ aiSynthesis: 'ON', aiSynthesisPatientVisible: false });
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: { ...fakeUser, privacyAreas: { ...fakeUser.privacyAreas, aiSynthesis: true } },
        }),
      ),
      http.get('*/api/link', () => HttpResponse.json({ links: [current], link: current, invite: null, code: null })),
      http.put('*/api/link/:linkId/ai-synthesis', async ({ request }) => {
        const body = (await request.json()) as { consent: boolean; patientVisible?: boolean };
        received.push(body);
        current = {
          ...current,
          aiSynthesis: body.consent ? 'ON' : 'OFF',
          aiSynthesisPatientVisible: body.consent ? Boolean(body.patientVisible) : false,
        };
        return HttpResponse.json({
          aiSynthesis: current.aiSynthesis,
          aiSynthesisPatientVisible: current.aiSynthesisPatientVisible,
        });
      }),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute('/conta');

    const card = await screen.findByRole('article', { name: 'Tereza Fictícia' });
    const shortBox = within(card).getByRole('checkbox', { name: 'Também quero ver uma versão curta da síntese' });
    expect(shortBox).not.toBeChecked();

    await user.click(shortBox);
    await waitFor(() => expect(received).toEqual([{ consent: true, patientVisible: true }]));
    await waitFor(() => expect(shortBox).toBeChecked());
  });
});

describe('paciente, em Meus registros (Fase 2, DEC-169)', () => {
  it('começa recolhido, mostra as 3 seções descritivas ao abrir e leva ao próprio registro pela fonte', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: { ...fakeUser, privacyAreas: { ...fakeUser.privacyAreas, aiSynthesis: true } },
        }),
      ),
      http.get('*/api/ai-synthesis', () =>
        HttpResponse.json({
          syntheses: [
            {
              id: 's-patient-1',
              linkId: 'link-1',
              periodFrom: '2026-10-26',
              periodTo: '2026-12-06',
              generatedAt: '2026-12-07T06:00:00Z',
              base: { from: '2026-10-26', to: '2026-12-06', records: 28, weeks: 6, areas: ['THOUGHT_RECORDS'] },
              content: {
                sections: [
                  {
                    key: 'MAIS_APARECE',
                    items: [{ kind: 'TEMA', text: 'Autocobrança nas reuniões.', sources: [] }],
                  },
                  {
                    key: 'MUDOU',
                    items: [{ kind: 'TENDENCIA', text: 'Sono e humor melhoraram ao longo das semanas.', sources: [] }],
                  },
                  {
                    key: 'AJUDA',
                    items: [
                      {
                        kind: 'EXPLICACAO_ALTERNATIVA',
                        text: 'Escrever uma explicação alternativa aliviou a ansiedade.',
                        sources: [{ area: 'THOUGHT_RECORDS', id: 'r1', date: '2026-11-05' }],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        }),
      ),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRoute('/registros');

    const card = await screen.findByRole('region', { name: /Síntese do período/ });
    // Começa recolhido.
    expect(within(card).queryByText('Autocobrança nas reuniões.')).not.toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Abrir' }));
    expect(within(card).getByText(/Não substitui a sua psicóloga/)).toBeInTheDocument();
    expect(within(card).getByRole('heading', { name: 'O que mais aparece' })).toBeInTheDocument();
    expect(within(card).getByRole('heading', { name: 'O que mudou no período' })).toBeInTheDocument();
    expect(within(card).getByRole('heading', { name: 'O que parece ajudar' })).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Pensamento · 05/11' })).toHaveAttribute(
      'href',
      '/pensamentos?semana=2026-11-02',
    );
  });

  it('quando a API devolve lista vazia, o cartão não aparece em Meus registros', async () => {
    server.use(
      http.get('*/api/auth/me', () =>
        HttpResponse.json({
          user: { ...fakeUser, privacyAreas: { ...fakeUser.privacyAreas, aiSynthesis: true } },
        }),
      ),
      http.get('*/api/ai-synthesis', () => HttpResponse.json({ syntheses: [] })),
    );
    renderRoute('/registros');

    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Síntese do período/ })).not.toBeInTheDocument();
  });
});

// Textos públicos da síntese só com a flag do app (DEC-158).
describe('Privacidade e Como funciona', () => {
  it.each([true, false])('flag %s: a seção da síntese aparece só com a flag', async (on) => {
    flag.on = on;
    renderRoute('/privacidade');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(Boolean(screen.queryByRole('heading', { name: 'Síntese do período com IA' }))).toBe(on);
  });

  it.each([true, false])('flag %s: Como funciona cita a síntese só com a flag', async (on) => {
    flag.on = on;
    renderRoute('/como-funciona');
    expect(await screen.findByRole('heading', { name: 'Para psicólogas e psiquiatras' })).toBeInTheDocument();
    expect(Boolean(screen.queryByText('Síntese do período:'))).toBe(on);
    expect(Boolean(screen.queryByText('Síntese com IA (opcional):'))).toBe(on);
  });
});
