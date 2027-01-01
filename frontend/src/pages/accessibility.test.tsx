import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ACCESSIBILITY, prefersReducedMotion, type AccessibilitySettings } from '../features/profile/accessibility';
import type { Action } from '../features/actions/actions-api';
import { renderRoute } from '../test/render';
import { fakeActivity, fakeAgenda, fakeSession, fakeThoughtRecord, fakeUser, loggedIn, server } from '../test/server';

// "Acessibilidade" em Conta e efeito dos 5 ajustes nas telas (DEC-076, DEC-087). Dados fictícios (regra 5).
beforeEach(() => {
  // "Hoje" fixo: as datas de 2026 aparecem sem o ano só enquanto 2026 é o ano atual (DEC-120).
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-24T18:00:00Z'));
  server.use(
    loggedIn,
    http.get('*/api/link', () => HttpResponse.json({ links: [], link: null, invite: null, code: null })),
  );
});

afterEach(() => {
  vi.useRealTimers();
  delete document.documentElement.dataset.comfortableReading;
  delete document.documentElement.dataset.reducedMotion;
  delete document.documentElement.dataset.motion;
  localStorage.clear();
});

function withAccessibility(overrides: Partial<AccessibilitySettings>) {
  const accessibility: AccessibilitySettings = { ...DEFAULT_ACCESSIBILITY, ...overrides };
  server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, accessibility } })),
    http.get('*/api/profile', () =>
      HttpResponse.json({
        profile: { fullName: null, palette: 'SALVIA', avatarVersion: null, accessibility },
      }),
    ),
  );
  return accessibility;
}

describe('/conta/acessibilidade', () => {
  it('mostra os quatro ajustes desligados e as animações Calmas por padrão, com descrição acessível', async () => {
    renderRoute('/conta/acessibilidade');

    const section = await screen.findByRole('region', { name: 'Preferências de acessibilidade' });
    const group = await within(section).findByRole('group', { name: 'Ajustes de acessibilidade' });
    expect(group).toHaveAccessibleDescription(/Valem neste aparelho e nos outros/);

    const checkboxes = within(group).getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(4);
    for (const checkbox of checkboxes) {
      expect(checkbox).not.toBeChecked();
    }
    expect(within(group).getByRole('checkbox', { name: /Linguagem direta/ })).toBeInTheDocument();
    expect(within(group).getByRole('checkbox', { name: /Uma coisa por vez/ })).toBeInTheDocument();
    expect(within(group).getByRole('checkbox', { name: /Leitura confortável/ })).toBeInTheDocument();
    expect(within(group).getByRole('checkbox', { name: /Sem pressão de tempo/ })).toBeInTheDocument();

    // Animações em três níveis (DEC-146): "Desligadas" é o antigo "Menos movimento".
    const motion = within(section).getByRole('group', { name: 'Animações' });
    expect(motion).toHaveAccessibleDescription(/Escolha quanto movimento você quer ver/);
    expect(within(motion).getAllByRole('radio')).toHaveLength(3);
    expect(within(motion).getByRole('radio', { name: /Calmas/ })).toBeChecked();
    expect(within(motion).getByRole('radio', { name: /Desligadas.*Menos movimento/ })).not.toBeChecked();
  });

  it('aplica prévia de leitura confortável e menos movimento na hora e grava na conta ao salvar', async () => {
    const patches: unknown[] = [];
    server.use(
      http.patch('*/api/profile', async ({ request }) => {
        const body = (await request.json()) as { accessibility?: Partial<AccessibilitySettings> };
        patches.push(body);
        return HttpResponse.json({
          profile: {
            fullName: null,
            palette: 'SALVIA',
            avatarVersion: null,
            accessibility: { ...DEFAULT_ACCESSIBILITY, ...body.accessibility },
          },
        });
      }),
    );

    const user = userEvent.setup();
    renderRoute('/conta/acessibilidade');

    const section = await screen.findByRole('region', { name: 'Preferências de acessibilidade' });
    await user.click(await within(section).findByRole('checkbox', { name: /Leitura confortável/ }));
    await user.click(within(section).getByRole('radio', { name: /Desligadas/ }));

    expect(document.documentElement.dataset.comfortableReading).toBe('true');
    expect(document.documentElement.dataset.reducedMotion).toBe('true');
    expect(localStorage.getItem('faisca:comfortable-reading')).toBeNull();
    expect(localStorage.getItem('faisca:reduced-motion')).toBeNull();

    await user.click(within(section).getByRole('button', { name: 'Salvar acessibilidade' }));

    await waitFor(() =>
      expect(patches).toEqual([
        {
          accessibility: {
            ...DEFAULT_ACCESSIBILITY,
            comfortableReading: true,
            reducedMotion: true,
            livelyMotion: false,
          },
        },
      ]),
    );
    await waitFor(() =>
      expect(within(section).getByRole('status')).toHaveTextContent('Pronto, ajustes salvos.'),
    );
    expect(localStorage.getItem('faisca:comfortable-reading')).toBe('true');
    expect(localStorage.getItem('faisca:reduced-motion')).toBe('true');
  });

  it('animações Vivas: prévia no <html>, grava exclusiva com menos movimento e fica no aparelho (DEC-146)', async () => {
    const patches: unknown[] = [];
    withAccessibility({ reducedMotion: true });
    server.use(
      http.patch('*/api/profile', async ({ request }) => {
        const body = (await request.json()) as { accessibility?: Partial<AccessibilitySettings> };
        patches.push(body);
        return HttpResponse.json({
          profile: {
            fullName: null,
            palette: 'SALVIA',
            avatarVersion: null,
            accessibility: { ...DEFAULT_ACCESSIBILITY, ...body.accessibility },
          },
        });
      }),
    );
    const user = userEvent.setup();
    renderRoute('/conta/acessibilidade');

    const motion = await screen.findByRole('group', { name: 'Animações' });
    expect(await within(motion).findByRole('radio', { name: /Desligadas/ })).toBeChecked();

    await user.click(within(motion).getByRole('radio', { name: /Vivas/ }));
    expect(document.documentElement.dataset.motion).toBe('lively');
    expect(document.documentElement.dataset.reducedMotion).toBeUndefined();

    await user.click(screen.getByRole('button', { name: 'Salvar acessibilidade' }));
    await waitFor(() =>
      expect(patches).toEqual([
        { accessibility: { ...DEFAULT_ACCESSIBILITY, reducedMotion: false, livelyMotion: true } },
      ]),
    );
    await waitFor(() => expect(localStorage.getItem('faisca:lively-motion')).toBe('true'));
    expect(localStorage.getItem('faisca:reduced-motion')).toBeNull();
  });

  it('sessão com animações Vivas: o rádio aparece marcado e o <html> recebe data-motion', async () => {
    withAccessibility({ livelyMotion: true });
    renderRoute('/conta/acessibilidade');

    const motion = await screen.findByRole('group', { name: 'Animações' });
    expect(await within(motion).findByRole('radio', { name: /Vivas/ })).toBeChecked();
    await waitFor(() => expect(document.documentElement.dataset.motion).toBe('lively'));
  });

  it('sessão de uma API anterior ao DEC-146 (sem livelyMotion): fica em Calmas', async () => {
    const older: Partial<AccessibilitySettings> = { ...DEFAULT_ACCESSIBILITY };
    delete older.livelyMotion;
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, accessibility: older } })),
      http.get('*/api/profile', () =>
        HttpResponse.json({ profile: { fullName: null, palette: 'SALVIA', avatarVersion: null, accessibility: older } }),
      ),
    );
    renderRoute('/conta/acessibilidade');

    const motion = await screen.findByRole('group', { name: 'Animações' });
    expect(await within(motion).findByRole('radio', { name: /Calmas/ })).toBeChecked();
    expect(document.documentElement.dataset.motion).toBeUndefined();
  });

  it('sair de Conta sem salvar desfaz a prévia das animações Vivas', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/conta/acessibilidade');

    const motion = await screen.findByRole('group', { name: 'Animações' });
    await user.click(await within(motion).findByRole('radio', { name: /Vivas/ }));
    expect(document.documentElement.dataset.motion).toBe('lively');

    await router.navigate('/novidades');
    await waitFor(() => expect(document.documentElement.dataset.motion).toBeUndefined());
  });

  it('sair de Conta sem salvar desfaz a prévia de leitura confortável e menos movimento', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/conta/acessibilidade');

    const section = await screen.findByRole('region', { name: 'Preferências de acessibilidade' });
    await user.click(await within(section).findByRole('checkbox', { name: /Leitura confortável/ }));
    expect(document.documentElement.dataset.comfortableReading).toBe('true');

    await router.navigate('/novidades');
    await waitFor(() => expect(document.documentElement.dataset.comfortableReading).toBeUndefined());
  });

  it('aplica leitura confortável e menos movimento da sessão ao abrir qualquer tela e mantém a navegação do topo acessível', async () => {
    withAccessibility({ comfortableReading: true, reducedMotion: true });
    renderRoute('/novidades');

    await waitFor(() => expect(document.documentElement.dataset.comfortableReading).toBe('true'));
    expect(document.documentElement.dataset.reducedMotion).toBe('true');
    expect(localStorage.getItem('faisca:comfortable-reading')).toBe('true');
    expect(localStorage.getItem('faisca:reduced-motion')).toBe('true');

    const banner = await screen.findByRole('banner');
    expect(within(banner).getByRole('link', { name: 'Mensagens' })).toBeInTheDocument();
    expect(within(banner).getByRole('link', { name: 'Ajuda: Como funciona o Faísca' })).toBeInTheDocument();
    expect(within(banner).getByRole('link', { name: 'Conta' })).toBeInTheDocument();
    expect(within(banner).getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });
});

describe('Efeitos dos ajustes de acessibilidade nas telas', () => {
  it('Linguagem direta troca expressões figuradas por textos literais em atividades, pensamentos, ação, planos e tarefas', async () => {
    withAccessibility({ directLanguage: true });
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    let activities = [fakeActivity({ name: 'Leitura fictícia', activityDate: today, status: 'PLANEJADA' })];
    const plannedAction: Action = {
      id: '00000000-0000-4000-8000-0000000000b1',
      name: 'Caminhada fictícia',
      actionDate: today,
      category: 'PRAZER',
      status: 'PLANEJADA',
      expectation: 5,
      pleasure: null,
      achievement: null,
      observation: null,
      evaluationEditableUntil: null,
      photos: [],
      photosDeadline: null,
      photosOpen: false,
      createdAt: '2026-09-20T12:00:00.000Z',
      updatedAt: '2026-09-20T12:00:00.000Z',
    };
    let actions = [plannedAction];
    server.use(
      http.get('*/api/activities', () => HttpResponse.json({ activities })),
      http.get('*/api/actions', () => HttpResponse.json({ actions })),
      http.get('*/api/plans', () => HttpResponse.json({ plans: [] })),
      http.get('*/api/tasks', () =>
        HttpResponse.json({
          tasks: [
            {
              id: '00000000-0000-4000-8000-0000000000a1',
              title: 'Reflexão fictícia',
              description: 'Observar momentos de calma.',
              agreedWith: null,
              agreedLinkId: null,
              responseStatus: null,
              responseText: null,
              respondedAt: null,
              responseDeadline: null,
              responseEditable: true,
              createdAt: '2026-09-20T12:00:00.000Z',
              updatedAt: '2026-09-20T12:00:00.000Z',
            },
          ],
        }),
      ),
    );

    const user = userEvent.setup();
    const { router, queryClient } = renderRoute('/registros');

    expect(await screen.findByRole('button', { name: 'Avaliar atividade' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Conta como foi?' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Criar um plano de ação' })).toBeInTheDocument();
    expect(screen.queryByText(/Combinou um plano de ação/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Não aconteceu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Registrar que não realizou' });
    expect(dialog).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    activities = [];
    await queryClient.invalidateQueries({ queryKey: ['activities'] });
    expect(await screen.findByText('Nenhuma atividade registrada nesta semana.')).toBeInTheDocument();

    await router.navigate('/pensamentos');
    expect(
      await screen.findByText(/Quando uma situação causar emoção ou pensamento forte/),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Use "Novo registro" para anotar uma situação\./)).toBeInTheDocument();

    await router.navigate('/pensamentos/novo');
    expect(await screen.findByText('O que você pensou naquele momento?')).toBeInTheDocument();

    await router.navigate('/acao');
    expect(await screen.findByRole('button', { name: 'Avaliar ação' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Não realizada' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Não realizada' }));
    const actionNotDoneDialog = await screen.findByRole('dialog', { name: 'Registrar que não realizou' });
    await user.click(within(actionNotDoneDialog).getByRole('button', { name: 'Cancelar' }));

    actions = [];
    await queryClient.invalidateQueries({ queryKey: ['actions'] });
    expect(await screen.findByText('Nenhuma ação registrada nesta semana.')).toBeInTheDocument();

    await router.navigate('/planos');
    expect(
      await screen.findByText(
        'Cada plano tem perguntas. Quando a situação do plano acontecer, faça um registro e responda às perguntas.',
      ),
    ).toBeInTheDocument();

    await router.navigate('/tarefas');
    await user.click(await screen.findByRole('button', { name: /Responder.*Reflexão fictícia/ }));
    const taskDialog = await screen.findByRole('dialog', { name: 'Responder à tarefa' });
    await user.click(within(taskDialog).getByRole('radio', { name: 'Não consegui fazer' }));
    expect(within(taskDialog).getByLabelText('O que aconteceu?')).toBeInTheDocument();
    await user.click(within(taskDialog).getByRole('radio', { name: 'Não faz sentido para mim agora' }));
    expect(within(taskDialog).getByLabelText('Comentário')).toBeInTheDocument();
  });

  it('Sem pressão de tempo esconde contagens regressivas, distâncias em dias e prazos em todas as telas aplicáveis', async () => {
    withAccessibility({ noTimePressure: true });
    const nextSession = fakeSession('2026-09-28', { time: '14:00' });
    const lastSession = fakeSession('2026-09-21', { time: '14:00' });
    const thoughtRecord = fakeThoughtRecord({
      id: '00000000-0000-4000-9000-000000000099',
      situationDate: '2026-09-22',
      editable: false,
      canAddAlternative: true,
      alternativeDeadline: { date: '2026-09-28', time: '14:00' },
    });
    server.use(
      http.get('*/api/appointments', () =>
        HttpResponse.json(
          fakeAgenda({
            status: 'ATIVA',
            schedule: { startDate: '2026-09-07', time: '14:00', frequency: 'SEMANAL' },
            upcoming: [nextSession],
            sessions: [lastSession, nextSession],
            last: lastSession,
            next: nextSession,
          }),
        ),
      ),
      http.get('*/api/appointments/cycle', () =>
        HttpResponse.json({
          today: '2026-09-24',
          cycle: {
            from: '2026-09-22',
            to: '2026-09-28',
            session: { date: '2026-09-28', time: '14:00' },
            previous: '2025-09-14',
            next: null,
            truncated: false,
          },
        }),
      ),
      http.get('*/api/activities', () =>
        HttpResponse.json({
          activities: [
            fakeActivity({
              name: 'Caminhada no parque',
              activityDate: '2026-09-22',
              status: 'CONCLUIDA',
              pleasure: 8,
              achievement: 7,
              photos: [],
              photosOpen: true,
              photosDeadline: { date: '2026-09-28', time: '14:00' },
            }),
          ],
        }),
      ),
      http.get('*/api/thought-records', () =>
        HttpResponse.json({
          thoughtRecords: [thoughtRecord],
        }),
      ),
      http.get('*/api/thought-records/:id', () => HttpResponse.json({ thoughtRecord })),
      http.get('*/api/reminders', () =>
        HttpResponse.json({
          settings: {
            channel: 'EMAIL',
            morningEnabled: false,
            morningTime: '08:00',
            eveningEnabled: false,
            eveningTime: '20:00',
            quietHoursEnabled: true,
            quietStart: '22:00',
            quietEnd: '07:00',
            pausedUntil: '2026-09-30',
            lastFallbackAt: null,
          },
          push: {
            configured: true,
            vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
            hasSubscription: false,
            subscriptionCount: 0,
          },
        }),
      ),
    );

    const { router } = renderRoute('/pensamentos');

    expect(await screen.findByRole('heading', { name: 'Consulta de 28/09' })).toBeInTheDocument();
    expect(screen.queryByText(/Sua consulta é/)).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Adicionar explicação alternativa' })).toBeInTheDocument();
    expect(screen.queryByText(/até seg, 28\/09/)).not.toBeInTheDocument();

    // Página de adicionar explicação alternativa: oculta o prazo na instrução.
    await router.navigate(`/pensamentos/${thoughtRecord.id}/alternativa`);
    expect(
      await screen.findByText('Você pode adicionar a explicação alternativa uma vez. Depois de salva, ela fica como está.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/até seg, 28\/09/)).not.toBeInTheDocument();

    // Meus registros: card de consultas sem distância relativa e fotos de atividade sem prazo.
    await router.navigate('/registros');
    const appointmentsRegion = await screen.findByRole('region', { name: 'Consultas' });
    expect(within(appointmentsRegion).getByText(/28\/09 às 14:00/)).toBeInTheDocument();
    expect(within(appointmentsRegion).queryByText(/·/)).not.toBeInTheDocument();
    expect(await screen.findByText('Até 10 fotos.')).toBeInTheDocument();
    expect(screen.queryByText(/Dá para adicionar ou remover/)).not.toBeInTheDocument();

    // Orientação neutra de período antigo ("há 1 ano", DEC-120) continua visível mesmo com Sem pressão de tempo.
    await router.navigate('/registros?semana=2024-09-16');
    expect(await screen.findByText(/há \d+ anos?/)).toBeInTheDocument();

    // Página de Consultas: lista de sessões sem distância relativa nem separador "·" órfão.
    await router.navigate('/consultas');
    const upcomingSection = await screen.findByRole('region', { name: 'Próximas' });
    expect(within(upcomingSection).getByText(/28\/09 às 14:00/)).toBeInTheDocument();
    expect(within(upcomingSection).queryByText(/·/)).not.toBeInTheDocument();

    // Notificações: lembretes pausados mostram apenas a data final, sem contagem relativa entre parênteses.
    await router.navigate('/conta/notificacoes');
    expect(await screen.findByText('Lembretes pausados até 30/09.')).toBeInTheDocument();
  });

  it('Uma coisa por vez divide o formulário de Pensamentos em 5 passos e valida antes de avançar', async () => {
    withAccessibility({ oneThingAtATime: true });
    const created: unknown[] = [];
    server.use(
      http.post('*/api/thought-records', async ({ request }) => {
        const body = await request.json();
        created.push(body);
        return HttpResponse.json({ thoughtRecord: fakeThoughtRecord() }, { status: 201 });
      }),
    );

    const user = userEvent.setup();
    renderRoute('/pensamentos/novo?dia=2026-09-24');

    expect(await screen.findByText('Passo 1 de 5')).toBeInTheDocument();
    expect(screen.getByLabelText('Situação')).toBeInTheDocument();
    expect(screen.queryByLabelText('Pensamento automático')).not.toBeInTheDocument();

    // Tenta avançar sem preencher a situação: continua no passo 1 com o erro.
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));
    expect(screen.getByText('Conte qual foi a situação.')).toBeInTheDocument();
    expect(screen.getByText('Passo 1 de 5')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Situação'), 'Reunião fictícia no trabalho');
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));

    // Passo 2: pensamento automático e crença.
    expect(screen.getByText('Passo 2 de 5')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Pensamento automático'), 'Vou errar tudo');
    fireEvent.change(screen.getByRole('slider', { name: 'O quanto acredito nesse pensamento' }), {
      target: { value: '7' },
    });
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));

    // Passo 3: emoções.
    expect(screen.getByText('Passo 3 de 5')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Ansiedade' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Intensidade: ansiedade' }), {
      target: { value: '8' },
    });
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));

    // Passo 4: comportamento e consequência.
    expect(screen.getByText('Passo 4 de 5')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Comportamento'), 'Fiquei calada');
    await user.type(screen.getByLabelText('Consequência'), 'Saí cansada');
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));

    // Passo 5: explicação alternativa (opcional) e botão de salvar.
    expect(screen.getByText('Passo 5 de 5')).toBeInTheDocument();
    expect(screen.getByLabelText('Explicação alternativa')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar registro' }));

    await waitFor(() => expect(created).toHaveLength(1));
  });

  it('Uma coisa por vez divide o formulário de Tensão em 3 passos e o de Ação em 2 ou 3 passos', async () => {
    withAccessibility({ oneThingAtATime: true });
    const user = userEvent.setup();
    const { router } = renderRoute('/tensao/novo?dia=2026-09-24');

    expect(await screen.findByText('Passo 1 de 3')).toBeInTheDocument();
    expect(screen.getByLabelText('O que estava acontecendo?')).toBeInTheDocument();
    expect(screen.queryByText('Tensão no corpo')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));
    expect(screen.getByText('Conte o que estava acontecendo.')).toBeInTheDocument();
    expect(screen.getByText('Passo 1 de 3')).toBeInTheDocument();

    await user.type(screen.getByLabelText('O que estava acontecendo?'), 'Situação fictícia');
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));
    expect(screen.getByText('Passo 2 de 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '‹ Anterior' }));
    expect(screen.getByText('Passo 1 de 3')).toBeInTheDocument();
    expect(screen.getByLabelText('O que estava acontecendo?')).toHaveValue('Situação fictícia');

    // Com texto escrito, sair pede confirmação (DEC-190).
    void router.navigate('/acao/nova?dia=2026-09-24');
    await user.click(await screen.findByRole('button', { name: 'Sair sem salvar' }));
    expect(await screen.findByText('Passo 1 de 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));
    expect(screen.getByText('Escolha o tipo da ação.')).toBeInTheDocument();
    expect(screen.getByText('Passo 1 de 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Já fiz' }));
    expect(screen.getByText('Passo 1 de 3')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Prazer/ }));
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));
    expect(screen.getByText('Passo 2 de 3')).toBeInTheDocument();
    await user.type(screen.getByLabelText('O que você vai fazer?'), 'Ouvir álbum fictício');
    fireEvent.change(screen.getByRole('slider', { name: 'Quanto espera gostar' }), { target: { value: '6' } });
    await user.click(screen.getByRole('button', { name: 'Próximo ›' }));
    expect(screen.getByText('Passo 3 de 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '‹ Anterior' }));
    expect(screen.getByText('Passo 2 de 3')).toBeInTheDocument();
    expect(screen.getByLabelText('O que você vai fazer?')).toHaveValue('Ouvir álbum fictício');
  });

  it('Menos movimento ativa prefersReducedMotion e usa rolagem instantânea (auto) ao navegar para âncora #hash', async () => {
    withAccessibility({ reducedMotion: true });
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const activity = fakeActivity({
      id: '00000000-0000-4000-8000-000000000077',
      name: 'Alongamento matinal',
      activityDate: today,
      status: 'CONCLUIDA',
      pleasure: 8,
      achievement: 7,
    });
    server.use(
      http.get('*/api/activities', () => HttpResponse.json({ activities: [activity] })),
    );

    const scrollSpy = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollSpy;

    try {
      renderRoute(`/registros#registro-${activity.id}`);

      expect(await screen.findByRole('heading', { name: 'Alongamento matinal' })).toBeInTheDocument();
      await waitFor(() => expect(document.documentElement.dataset.reducedMotion).toBe('true'));
      expect(prefersReducedMotion()).toBe(true);
      await waitFor(() =>
        expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'auto', block: 'center' }),
      );
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });
});
