import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatientSummary } from '../features/therapist/therapist-api';
import type { ReadInfo, UnreadResponse } from '../features/therapist/read-marks-api';
import type { ThoughtRecord } from '../features/thought-records/thought-records-api';
import { renderRoute } from '../test/render';
import { fakeAgenda, fakeTensionEpisode, fakeThoughtRecord, fakeUser, outdatedPrivacy, server } from '../test/server';
import { SHARED_AREAS } from '../features/links/links-api';

// Telas do "Lido" da terapeuta (DEC-058). Dados fictícios (regra 5). "Hoje": quinta, 24/09/2026.
const PATIENT_ID = '00000000-0000-4000-8000-00000000000a';
const BASE = `*/api/therapist/patients/${PATIENT_ID}`;
const MARKS = `*/api/therapist/read-marks/${PATIENT_ID}`;
const TODAY = '2026-09-24';

const therapist = { ...fakeUser, profiles: { patient: false, therapist: true } };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-24T18:00:00Z'));
  server.use(http.get('*/api/auth/me', () => HttpResponse.json({ user: therapist })));
});

afterEach(() => {
  vi.useRealTimers();
});

const summary: PatientSummary = {
  patient: { id: PATIENT_ID, name: 'Paula Fictícia', email: 'paula@faisca.test', linkedAt: '2026-09-01T15:00:00.000Z', avatarVersion: null },
  today: TODAY,
  lastAppointment: null,
  nextAppointment: null,
  agendaStatus: 'SEM_AGENDA',
  pause: null,
  highlight: { from: '2026-09-18', to: TODAY, reason: 'LAST_7_DAYS' },
  access: { kind: 'PSICOLOGIA', sharedAreas: [...SHARED_AREAS] },
};

function withRead<T>(record: T, readStatus: ReadInfo['readStatus'], readAt: string | null = null) {
  return { ...record, readStatus, readAt };
}

const emptyUnread: UnreadResponse = {
  thoughtRecords: [],
  tensionEpisodes: [],
  actions: [],
  aboutMe: [],
  planEntries: [],
  tasks: [],
  counts: { thoughtRecords: 0, tensionEpisodes: 0, actions: 0, aboutMe: 0, planEntries: 0, tasks: 0 },
};

// A API simulada da terapeuta: resumo, semana (sem ciclo), os pensamentos e os registros para ler.
// Guarda as escritas nas marcas.
function therapistApi({
  thoughts = [] as (ThoughtRecord & ReadInfo)[],
  unread = emptyUnread,
} = {}) {
  const writes: { method: string; body: unknown }[] = [];
  server.use(
    http.get(BASE, () => HttpResponse.json(summary)),
    http.get(`${BASE}/cycle`, () => HttpResponse.json({ today: TODAY, cycle: null })),
    http.get(`${BASE}/appointments`, () => HttpResponse.json(fakeAgenda())),
    http.get(`${BASE}/activities`, () => HttpResponse.json({ activities: [] })),
    http.get(`${BASE}/thought-records`, () => HttpResponse.json({ thoughtRecords: thoughts })),
    http.get(`${BASE}/unread`, () => HttpResponse.json(unread)),
    http.put(MARKS, async ({ request }) => {
      const body = (await request.json()) as { items: unknown[] };
      writes.push({ method: 'PUT', body });
      return HttpResponse.json({ marked: body.items.length, readAt: '2026-09-24T18:00:00.000Z' });
    }),
    http.delete(MARKS, async ({ request }) => {
      writes.push({ method: 'DELETE', body: await request.json() });
      return HttpResponse.json({ unmarked: 1 });
    }),
  );
  return writes;
}

describe('no cartão', () => {
  it('"Marcar como lido" grava a marca do registro', async () => {
    const record = fakeThoughtRecord({ situation: 'Para ler' });
    const writes = therapistApi({ thoughts: [withRead(record, 'NAO_LIDO')] });
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    const card = await screen.findByRole('article', { name: 'Registro: Para ler' });
    await user.click(within(card).getByRole('button', { name: 'Marcar como lido: Para ler' }));

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({ method: 'PUT', body: { items: [{ type: 'THOUGHT_RECORD', id: record.id }] } });
  });

  it('lido: a data e "Marcar como não lido", que desfaz', async () => {
    const record = fakeThoughtRecord({ situation: 'Já lido' });
    const writes = therapistApi({ thoughts: [withRead(record, 'LIDO', '2026-09-23T15:00:00.000Z')] });
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    const card = await screen.findByRole('article', { name: 'Registro: Já lido' });
    expect(within(card).getByText('Lido em 23/09')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Marcar como não lido: Já lido' }));

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.method).toBe('DELETE');
  });

  it('se a marca não for gravada, avisa no cartão', async () => {
    therapistApi({ thoughts: [withRead(fakeThoughtRecord({ situation: 'Falhou' }), 'NAO_LIDO')] });
    server.use(http.put(MARKS, () => HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status: 500 })));
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    const card = await screen.findByRole('article', { name: 'Registro: Falhou' });
    await user.click(within(card).getByRole('button', { name: 'Marcar como lido: Falhou' }));

    expect(await within(card).findByRole('alert')).toHaveTextContent('Não deu para registrar agora');
  });

  it('atualizado: o selo e o botão para ler de novo', async () => {
    therapistApi({
      thoughts: [withRead(fakeThoughtRecord({ situation: 'Mudou' }), 'ATUALIZADO', '2026-09-22T15:00:00.000Z')],
    });
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    const card = await screen.findByRole('article', { name: 'Registro: Mudou' });
    expect(within(card).getByText('Atualizado depois que você leu')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Marcar como lido: Mudou' })).toBeInTheDocument();
  });
});

describe('"Marcar todos como lidos"', () => {
  it('marca só os pendentes da lista aberta, depois de confirmar', async () => {
    const a = fakeThoughtRecord({ situation: 'A' });
    const b = fakeThoughtRecord({ situation: 'B' });
    const c = fakeThoughtRecord({ situation: 'C' });
    const writes = therapistApi({
      thoughts: [withRead(a, 'NAO_LIDO'), withRead(b, 'ATUALIZADO'), withRead(c, 'LIDO', '2026-09-23T15:00:00.000Z')],
    });
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    await user.click(await screen.findByRole('button', { name: 'Marcar todos como lidos (2)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Marcar 2 registros como lidos?' });
    expect(writes).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como lidos' }));

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.body).toEqual({
      items: [
        { type: 'THOUGHT_RECORD', id: a.id },
        { type: 'THOUGHT_RECORD', id: b.id },
      ],
    });
    expect(await screen.findByRole('status')).toHaveTextContent('2 registros marcados como lidos.');
  });

  it('na aba, quando a lista fica sem pendentes, o foco vai para o aviso', async () => {
    const record = fakeThoughtRecord({ situation: 'A' });
    therapistApi({ thoughts: [withRead(record, 'NAO_LIDO')] });
    let marked = false;
    server.use(
      http.get(`${BASE}/thought-records`, () =>
        HttpResponse.json({
          thoughtRecords: [withRead(record, marked ? 'LIDO' : 'NAO_LIDO', marked ? '2026-09-24T18:00:00.000Z' : null)],
        }),
      ),
      http.put(MARKS, () => {
        marked = true;
        return HttpResponse.json({ marked: 1, readAt: '2026-09-24T18:00:00.000Z' });
      }),
    );
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    await user.click(await screen.findByRole('button', { name: 'Marcar todos como lidos (1)' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Marcar como lidos' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
    expect(screen.getByRole('status')).toHaveTextContent('1 registro marcado como lido.');
  });

  it('o nome do botão leva só o começo de uma situação longa', async () => {
    therapistApi({ thoughts: [withRead(fakeThoughtRecord({ situation: 'Uma situação '.repeat(20) }), 'NAO_LIDO')] });
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    const button = await screen.findByRole('button', { name: /^Marcar como lido: / });
    expect(button.getAttribute('aria-label')!.length).toBeLessThan(80);
    expect(button.getAttribute('aria-label')).toMatch(/…$/);
  });

  it('cancelar não grava nada; sem pendentes, o botão nem aparece', async () => {
    const writes = therapistApi({ thoughts: [withRead(fakeThoughtRecord({ situation: 'A' }), 'NAO_LIDO')] });
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    await user.click(await screen.findByRole('button', { name: 'Marcar todos como lidos (1)' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));

    expect(writes).toEqual([]);
  });

  it('se não gravar, o aviso aparece no diálogo, que continua aberto', async () => {
    therapistApi({ thoughts: [withRead(fakeThoughtRecord({ situation: 'A' }), 'NAO_LIDO')] });
    server.use(http.put(MARKS, () => HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status: 500 })));
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=pensamentos&semana=2026-09-21`);

    await user.click(await screen.findByRole('button', { name: 'Marcar todos como lidos (1)' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como lidos' }));

    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('registros para ler', () => {
  it('abre a pauta anterior somente para leitura e a esconde se a área deixa de estar liberada', async () => {
    const archive = '00000000-0000-4000-8000-00000000000b';
    let allowed = true;
    therapistApi();
    server.use(http.get(`${BASE}/session-priorities`, ({ request }) => {
      const selected = new URL(request.url).searchParams.get('archive');
      return HttpResponse.json({
        records: allowed && selected === archive ? [{ type: 'ACTIVITY', id: PATIENT_ID, title: 'Pauta arquivada fictícia', date: '2026-09-15' }] : [],
        history: allowed ? [{ id: archive, date: '2026-09-16' }] : [],
        nextChangeAt: null,
      });
    }));
    const user = userEvent.setup();
    const { queryClient } = renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Pautas anteriores' }), archive);
    expect(await screen.findByRole('link', { name: /Pauta arquivada fictícia/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Marcar como lido/ })).not.toBeInTheDocument();

    allowed = false;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['therapist', PATIENT_ID, 'session-priorities'] });
    });
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /Pauta arquivada fictícia/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('combobox', { name: 'Pautas anteriores' })).not.toBeInTheDocument();
    });
  });
  const old = fakeThoughtRecord({ situation: 'Pensamento antigo', situationDate: '2026-08-10' });
  const episode = fakeTensionEpisode({ situation: 'Tensão do meio', episodeDate: '2026-09-01' });
  const unread: UnreadResponse = {
    thoughtRecords: [withRead(old, 'NAO_LIDO')],
    tensionEpisodes: [withRead(episode, 'ATUALIZADO', '2026-09-02T12:00:00.000Z')],
    actions: [],
    aboutMe: [],
    planEntries: [],
  tasks: [],
    counts: { thoughtRecords: 1, tensionEpisodes: 1, actions: 0, aboutMe: 0, planEntries: 0, tasks: 0 },
  };

  it('o card acima das abas mostra a divisão "para ler" sem misturar no contador das abas do ciclo', async () => {
    therapistApi({ unread });
    renderRoute(`/pacientes/${PATIENT_ID}`);

    const card = await screen.findByRole('region', { name: '2 registros para ler' });
    expect(within(card).getByText('1 pensamento · 1 episódio de tensão')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pensamentos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ação' })).toBeInTheDocument();
  });

  it('a visão junta as áreas do mais antigo ao mais novo e volta ao ciclo', async () => {
    therapistApi({ unread });
    const user = userEvent.setup();
    const { router } = renderRoute(`/pacientes/${PATIENT_ID}`);

    await user.click(await screen.findByRole('button', { name: 'Ver os registros para ler' }));
    await waitFor(() => expect(router.state.location.search).toBe('?aba=para-ler'));

    expect(within(screen.getByRole('region', { name: 'Para ler' })).getAllByRole('article')).toHaveLength(2);
    expect(screen.getByText('Pensamento · seg, 10/08')).toBeInTheDocument();
    expect(screen.getByText('Tensão · ter, 01/09')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marcar todos como lidos (2)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '‹ Voltar ao ciclo' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('marca somente os selecionados, incluindo a pauta atual, sem retirar a prioridade', async () => {
    const priority = fakeThoughtRecord({ situation: 'Experiência prioritária fictícia' });
    const alreadyRead = fakeThoughtRecord({ situation: 'Prioridade já lida' });
    const writes = therapistApi({ unread });
    let marked = false;
    server.use(
      http.get(`${BASE}/session-priorities`, () => HttpResponse.json({ records: [
        { type: 'THOUGHT_RECORD', id: priority.id, date: priority.situationDate, title: priority.situation, readStatus: marked ? 'LIDO' : 'NAO_LIDO', readAt: marked ? '2026-09-24T18:00:00.000Z' : null },
        { type: 'THOUGHT_RECORD', id: alreadyRead.id, date: alreadyRead.situationDate, title: alreadyRead.situation, readStatus: 'LIDO', readAt: '2026-09-24T18:00:00.000Z' },
      ], history: [], nextChangeAt: null })),
      http.get(`${BASE}/unread`, () => HttpResponse.json(marked ? { ...unread, tensionEpisodes: [], counts: { ...unread.counts, tensionEpisodes: 0 } } : unread)),
      http.put(MARKS, async ({ request }) => {
        const body = await request.json();
        writes.push({ method: 'PUT', body });
        marked = true;
        return HttpResponse.json({ marked: 2, readAt: '2026-09-24T18:00:00.000Z' });
      }),
    );
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);
    await screen.findByRole('link', { name: /Experiência prioritária fictícia/ });
    await user.click(await screen.findByRole('button', { name: 'Selecionar registros' }));
    expect(screen.getByRole('button', { name: 'Marcar selecionados como lidos (0)' })).toBeDisabled();
    expect(screen.queryByRole('checkbox', { name: /Prioridade já lida/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Experiência prioritária fictícia/ }));
    await user.click(screen.getByRole('checkbox', { name: /Tensão do meio/ }));
    expect(screen.getByRole('checkbox', { name: /Pensamento antigo/ })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Marcar selecionados como lidos (2)' }));
    expect(writes).toEqual([]);
    await user.click(within(await screen.findByRole('dialog', { name: 'Marcar 2 registros como lidos?' })).getByRole('button', { name: 'Marcar como lidos' }));

    await waitFor(() => expect(writes).toEqual([{ method: 'PUT', body: { items: [
      { type: 'THOUGHT_RECORD', id: priority.id }, { type: 'TENSION_EPISODE', id: episode.id },
    ] } }]));
    expect(await screen.findByRole('button', { name: 'Selecionar registros' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Experiência prioritária fictícia/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marcar como lido: Pensamento antigo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar como lido: Tensão do meio' })).not.toBeInTheDocument();
  });

  it('mantém a seleção após falha e permite cancelá-la sem marcar outros registros', async () => {
    therapistApi({ unread });
    let attempts = 0;
    server.use(http.put(MARKS, () => {
      attempts += 1;
      return HttpResponse.json({ error: { code: 'ERR', message: 'Falha' } }, { status: 500 });
    }));
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);
    await user.click(await screen.findByRole('button', { name: 'Selecionar registros' }));
    await user.click(screen.getByRole('checkbox', { name: /Pensamento antigo/ }));
    await user.click(screen.getByRole('button', { name: 'Marcar selecionados como lidos (1)' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como lidos' }));
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('checkbox', { name: /Pensamento antigo/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Cancelar seleção' }));
    expect(screen.queryByRole('checkbox', { name: /Pensamento antigo/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marcar todos como lidos (2)' })).toBeInTheDocument();
    expect(attempts).toBe(1);
  });

  it('não fecha a confirmação nem permite outro envio enquanto a marcação está em andamento', async () => {
    therapistApi({ unread });
    let finish!: () => void;
    const saving = new Promise<void>((resolve) => { finish = resolve; });
    let marked = false;
    server.use(
      http.put(MARKS, async () => {
        await saving;
        marked = true;
        return HttpResponse.json({ marked: 1, readAt: '2026-09-24T18:00:00.000Z' });
      }),
      http.get(`${BASE}/unread`, () => HttpResponse.json(marked ? { ...unread, thoughtRecords: [], counts: { ...unread.counts, thoughtRecords: 0 } } : unread)),
    );
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);
    await user.click(await screen.findByRole('button', { name: 'Selecionar registros' }));
    await user.click(screen.getByRole('checkbox', { name: /Pensamento antigo/ }));
    await user.click(screen.getByRole('button', { name: 'Marcar selecionados como lidos (1)' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como lidos' }));
    try {
      const confirming = await within(dialog).findByRole('button', { name: 'Marcando…' });
      expect(confirming).toHaveAttribute('aria-disabled', 'true');
      expect(confirming).toHaveFocus();
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
      const cancel = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(cancel);
      expect(cancel.defaultPrevented).toBe(true);
      expect(dialog).toBeInTheDocument();
    } finally {
      finish();
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('button', { name: 'Selecionar registros' })).toBeInTheDocument();
  });

  it('retira escolhas que ficaram indisponíveis enquanto a confirmação estava aberta', async () => {
    const writes = therapistApi({ unread });
    let shared = true;
    server.use(http.get(`${BASE}/unread`, () => HttpResponse.json(shared ? unread : {
      ...unread, thoughtRecords: null, counts: { ...unread.counts, thoughtRecords: null },
    })));
    const user = userEvent.setup();
    const { queryClient } = renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);
    await user.click(await screen.findByRole('button', { name: 'Selecionar registros' }));
    await user.click(screen.getByRole('checkbox', { name: /Pensamento antigo/ }));
    await user.click(screen.getByRole('checkbox', { name: /Tensão do meio/ }));
    await user.click(screen.getByRole('button', { name: 'Marcar selecionados como lidos (2)' }));
    const dialog = await screen.findByRole('dialog');
    shared = false;
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ['therapist', PATIENT_ID, 'unread'] }); });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('A seleção mudou');
    expect(within(dialog).getByRole('button', { name: 'Marcar como lidos' })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('checkbox', { name: /Pensamento antigo/ })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Tensão do meio/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Marcar selecionados como lidos (1)' })).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('sem nada para ler: sem card nem contador no ciclo', async () => {
    therapistApi();
    let unreadAnswered = false;
    server.use(
      http.get(`${BASE}/unread`, () => {
        unreadAnswered = true;
        return HttpResponse.json(emptyUnread);
      }),
    );
    renderRoute(`/pacientes/${PATIENT_ID}`);

    // Só confere depois que a lista de "para ler" chegou: antes, o card não apareceria de todo jeito.
    await waitFor(() => expect(unreadAnswered).toBe(true));
    await screen.findByText(/^Nada registrado/);
    expect(screen.queryByRole('region', { name: /para ler$/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pensamentos' })).toBeInTheDocument();
  });

  it('sem aceite em nenhuma área e sem Atividades liberada, um link para "Para ler" abre o ciclo', async () => {
    therapistApi({ unread });
    // As atividades destacadas (DEC-147) não pedem aceite de área: com Atividades liberada, o "Para ler" abriria.
    server.use(
      http.get(BASE, () =>
        HttpResponse.json({ ...summary, access: { ...summary.access, sharedAreas: SHARED_AREAS.filter((area) => area !== 'ACTIVITIES') } }),
      ),
    );
    server.use(http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...therapist, ...outdatedPrivacy } })));
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    // Sem Atividades, a primeira aba liberada é Pensamentos.
    expect(await screen.findByRole('button', { name: 'Pensamentos', pressed: true })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Para ler' })).not.toBeInTheDocument();
    expect(screen.queryByText('Carregando os registros…')).not.toBeInTheDocument();
  });

  it('sem nada para ler: a visão diz que está tudo lido', async () => {
    therapistApi();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    expect(await screen.findByText('Você já leu todos os registros de Paula.')).toBeInTheDocument();
  });

  it('marcar na visão tira o registro e leva o foco ao título', async () => {
    therapistApi({ unread });
    let marked = false;
    server.use(
      http.get(`${BASE}/unread`, () => HttpResponse.json(marked ? emptyUnread : unread)),
      http.put(MARKS, () => {
        marked = true;
        return HttpResponse.json({ marked: 1, readAt: '2026-09-24T18:00:00.000Z' });
      }),
    );
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    await user.click(await screen.findByRole('button', { name: 'Marcar como lido: Pensamento antigo' }));

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Para ler' })).toHaveFocus());
  });

  it('"Carregar mais" busca a página seguinte pelo cursor, move o foco para o primeiro novo e some no fim (DEC-139)', async () => {
    therapistApi();
    const cursors: (string | null)[] = [];
    server.use(
      http.get(`${BASE}/unread`, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        cursors.push(cursor);
        if (!cursor) {
          return HttpResponse.json({
            ...emptyUnread,
            thoughtRecords: [withRead(old, 'NAO_LIDO')],
            counts: { ...emptyUnread.counts, thoughtRecords: 1, tensionEpisodes: 1 },
            nextCursor: 'cursor-p2',
          });
        }
        return HttpResponse.json({
          ...emptyUnread,
          tensionEpisodes: [withRead(episode, 'ATUALIZADO', '2026-09-02T12:00:00.000Z')],
          counts: { ...emptyUnread.counts, thoughtRecords: 1, tensionEpisodes: 1 },
          nextCursor: null,
        });
      }),
    );
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    const region = await screen.findByRole('region', { name: 'Para ler' });
    expect(within(region).getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Marcar todos como lidos (1)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Selecionar registros' }));
    await user.click(screen.getByRole('checkbox', { name: /Pensamento antigo/ }));

    await user.click(screen.getByRole('button', { name: 'Carregar mais' }));

    await waitFor(() => expect(within(region).getAllByRole('article')).toHaveLength(2));
    expect(cursors).toEqual([null, 'cursor-p2']);
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marcar selecionados como lidos (1)' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Pensamento antigo/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Tensão do meio/ })).not.toBeChecked();
    expect(screen.getByText('Tensão · ter, 01/09').closest('li')).toHaveFocus();
  });

  it('se "Carregar mais" falhar, mantém a lista já carregada e permite tentar de novo', async () => {
    therapistApi();
    let failNext = true;
    server.use(
      http.get(`${BASE}/unread`, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (!cursor) {
          return HttpResponse.json({
            ...emptyUnread,
            thoughtRecords: [withRead(old, 'NAO_LIDO')],
            counts: { ...emptyUnread.counts, thoughtRecords: 1, tensionEpisodes: 1 },
            nextCursor: 'cursor-p2',
          });
        }
        if (failNext) {
          return HttpResponse.json({ error: { code: 'ERR', message: 'Falha' } }, { status: 500 });
        }
        return HttpResponse.json({
          ...emptyUnread,
          tensionEpisodes: [withRead(episode, 'NAO_LIDO')],
          counts: { ...emptyUnread.counts, thoughtRecords: 1, tensionEpisodes: 1 },
          nextCursor: null,
        });
      }),
    );
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    const region = await screen.findByRole('region', { name: 'Para ler' });
    expect(await within(region).findAllByRole('article')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Carregar mais' }));

    expect(
      await screen.findByText('Não conseguimos carregar mais registros. Confira sua conexão e tente de novo.'),
    ).toBeInTheDocument();
    expect(within(region).getAllByRole('article')).toHaveLength(1);

    failNext = false;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    await waitFor(() => expect(within(region).getAllByRole('article')).toHaveLength(2));
  });
});

describe('lista de pacientes e Novidades', () => {
  it('"4 para ler" ao lado do nome; zero não mostra nada', async () => {
    server.use(
      http.get('*/api/links/patients', () =>
        HttpResponse.json({
          patients: [
            { id: PATIENT_ID, name: 'Paula Fictícia', email: 'paula@faisca.test', linkedAt: '2026-09-01T15:00:00.000Z', avatarVersion: null, unreadCount: 4 },
            {
              id: '00000000-0000-4000-8000-00000000000b',
              name: 'Pedro Fictício',
              email: 'pedro@faisca.test',
              linkedAt: '2026-09-02T15:00:00.000Z',
              avatarVersion: null,
              unreadCount: 0,
            },
          ],
        }),
      ),
      http.get('*/api/therapist/patients/:id', () => HttpResponse.json(summary)),
    );
    renderRoute('/pacientes');

    const paula = await screen.findByRole('link', { name: /Paula Fictícia/ });
    expect(within(paula).getByText('4 para ler')).toBeInTheDocument();
    const pedro = screen.getByRole('link', { name: /Pedro Fictício/ });
    expect(within(pedro).queryByText(/para ler/)).not.toBeInTheDocument();
  });

  // Total de todos os pacientes no topo e quem tem algo para ler sobe na lista (DEC-083).
  function listed(id: string, name: string, unreadCount: number) {
    return { id, name, email: `${id.slice(-1)}@faisca.test`, linkedAt: '2026-09-01T15:00:00.000Z', avatarVersion: null, unreadCount };
  }

  it('o total no topo soma todos e quem tem algo para ler sobe, do maior para o menor', async () => {
    server.use(
      http.get('*/api/links/patients', () =>
        HttpResponse.json({
          patients: [
            listed('00000000-0000-4000-8000-00000000000a', 'Ana Fictícia', 0),
            listed('00000000-0000-4000-8000-00000000000b', 'Bruno Fictício', 2),
            listed('00000000-0000-4000-8000-00000000000c', 'Carla Fictícia', 0),
            listed('00000000-0000-4000-8000-00000000000d', 'Davi Fictício', 10),
          ],
        }),
      ),
      http.get('*/api/therapist/patients/:id', () => HttpResponse.json(summary)),
    );
    renderRoute('/pacientes');

    const total = await screen.findByRole('region', { name: '12 registros para ler' });
    expect(within(total).getByText('de 2 pacientes')).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'Vinculados' });
    const names = within(list)
      .getAllByRole('link')
      .map((link) => link.textContent?.match(/(Ana|Bruno|Carla|Davi)/)?.[1]);
    expect(names).toEqual(['Davi', 'Bruno', 'Ana', 'Carla']);
  });

  it('um registro de um paciente: singular; tudo lido: sem o total', async () => {
    let unread = 1;
    server.use(
      http.get('*/api/links/patients', () =>
        HttpResponse.json({ patients: [listed('00000000-0000-4000-8000-00000000000a', 'Ana Fictícia', unread)] }),
      ),
      http.get('*/api/therapist/patients/:id', () => HttpResponse.json(summary)),
    );
    const first = renderRoute('/pacientes');

    const total = await screen.findByRole('region', { name: '1 registro para ler' });
    expect(within(total).getByText('de 1 paciente')).toBeInTheDocument();
    first.unmount();

    unread = 0;
    renderRoute('/pacientes');
    await screen.findByRole('link', { name: /Ana Fictícia/ });
    expect(screen.queryByText(/para ler/)).not.toBeInTheDocument();
  });

  it('a novidade do "Lido" aparece para a terapeuta e não para a paciente', async () => {
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...therapist, pendingAnnouncement: '2026-10-lido' } })),
    );
    const first = renderRoute('/pacientes');
    expect(await screen.findByRole('region', { name: 'Novidade: o que você ainda tem para ler' })).toBeInTheDocument();
    first.unmount();

    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, pendingAnnouncement: '2026-10-lido' } })),
    );
    renderRoute('/registros');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /Novidade/ })).not.toBeInTheDocument();
  });
});

describe('filtro por tipo em Para ler (DEC-186)', () => {
  it('esconde a barra de filtros quando só há um tipo pendente', async () => {
    const thought = withRead(fakeThoughtRecord({ situation: 'Só pensamento' }), 'NAO_LIDO');
    therapistApi({
      unread: {
        ...emptyUnread,
        thoughtRecords: [thought],
        counts: { ...emptyUnread.counts, thoughtRecords: 1 },
      },
    });
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    await screen.findByRole('article', { name: 'Registro: Só pensamento' });
    expect(screen.queryByRole('group', { name: 'Filtrar por tipo de registro' })).not.toBeInTheDocument();
  });

  it('filtra por tipo na API e marca como lidos apenas os registros filtrados', async () => {
    const thought = withRead(fakeThoughtRecord({ id: '00000000-0000-4000-8000-000000000011', situation: 'Pensamento pendente' }), 'NAO_LIDO');
    const tension = withRead(fakeTensionEpisode({ id: '00000000-0000-4000-8000-000000000022', situation: 'Tensão pendente' }), 'NAO_LIDO');
    const requestedTypes: (string | null)[] = [];
    const writes = therapistApi();
    server.use(
      http.get(`${BASE}/unread`, ({ request }) => {
        const type = new URL(request.url).searchParams.get('type');
        requestedTypes.push(type);
        const counts = { ...emptyUnread.counts, thoughtRecords: 1, tensionEpisodes: 1 };
        if (type === 'TENSION_EPISODE') {
          return HttpResponse.json({ ...emptyUnread, tensionEpisodes: [tension], counts });
        }
        return HttpResponse.json({ ...emptyUnread, thoughtRecords: [thought], tensionEpisodes: [tension], counts });
      }),
    );

    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    const group = await screen.findByRole('group', { name: 'Filtrar por tipo de registro' });
    expect(within(group).getByRole('button', { name: /Todos/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(group).getByRole('button', { name: /Pensamentos/ })).toBeInTheDocument();

    await user.click(within(group).getByRole('button', { name: /Tensão/ }));

    await waitFor(() => expect(requestedTypes).toContain('TENSION_EPISODE'));
    await screen.findByRole('article', { name: 'Episódio: Tensão pendente' });
    expect(screen.queryByRole('article', { name: 'Registro: Pensamento pendente' })).not.toBeInTheDocument();

    const markFiltered = screen.getByRole('button', { name: 'Marcar Tensão como lidos (1)' });
    await user.click(markFiltered);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Marcar 1 registro de Tensão como lido?')).toBeInTheDocument();
    expect(within(dialog).getByText(/Os outros tipos continuam pendentes/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como lidos' }));

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({ method: 'PUT', body: { items: [{ type: 'TENSION_EPISODE', id: tension.id }] } });
  });

  it('trocar o filtro durante "Selecionar registros" limpa a seleção e mantém o modo aberto', async () => {
    const thought = withRead(fakeThoughtRecord({ id: '00000000-0000-4000-8000-000000000031', situation: 'Pensamento 1' }), 'NAO_LIDO');
    const tension = withRead(fakeTensionEpisode({ id: '00000000-0000-4000-8000-000000000032', situation: 'Tensão 1' }), 'NAO_LIDO');
    therapistApi();
    server.use(
      http.get(`${BASE}/unread`, ({ request }) => {
        const type = new URL(request.url).searchParams.get('type');
        const counts = { ...emptyUnread.counts, thoughtRecords: 1, tensionEpisodes: 1 };
        if (type === 'THOUGHT_RECORD') return HttpResponse.json({ ...emptyUnread, thoughtRecords: [thought], counts });
        if (type === 'TENSION_EPISODE') return HttpResponse.json({ ...emptyUnread, tensionEpisodes: [tension], counts });
        return HttpResponse.json({ ...emptyUnread, thoughtRecords: [thought], tensionEpisodes: [tension], counts });
      }),
    );

    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    await screen.findByRole('article', { name: 'Registro: Pensamento 1' });
    await user.click(screen.getByRole('button', { name: 'Selecionar registros' }));
    await user.click(screen.getByRole('checkbox', { name: 'Selecionar: Pensamento: Pensamento 1' }));
    expect(screen.getByText('1 selecionado')).toBeInTheDocument();

    const group = screen.getByRole('group', { name: 'Filtrar por tipo de registro' });
    await user.click(within(group).getByRole('button', { name: /Tensão/ }));

    await screen.findByRole('article', { name: 'Episódio: Tensão 1' });
    expect(screen.getByText('0 selecionados')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar seleção' })).toBeInTheDocument();
  });

  it('volta automaticamente para Todos quando o tipo filtrado zera', async () => {
    const thought = withRead(fakeThoughtRecord({ id: '00000000-0000-4000-8000-000000000041', situation: 'Pensamento restante' }), 'NAO_LIDO');
    const tension = withRead(fakeTensionEpisode({ id: '00000000-0000-4000-8000-000000000042', situation: 'Tensão única' }), 'NAO_LIDO');
    let tensionPending = true;
    therapistApi();
    server.use(
      http.get(`${BASE}/unread`, ({ request }) => {
        const type = new URL(request.url).searchParams.get('type');
        const counts = { ...emptyUnread.counts, thoughtRecords: 1, tensionEpisodes: tensionPending ? 1 : 0 };
        if (type === 'TENSION_EPISODE') {
          return HttpResponse.json({ ...emptyUnread, tensionEpisodes: tensionPending ? [tension] : [], counts });
        }
        return HttpResponse.json({
          ...emptyUnread,
          thoughtRecords: [thought],
          tensionEpisodes: tensionPending ? [tension] : [],
          counts,
        });
      }),
      http.put(MARKS, async () => {
        tensionPending = false;
        return HttpResponse.json({ marked: 1, readAt: '2026-09-24T18:00:00.000Z' });
      }),
    );

    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler&tipo=tensao`);

    const card = await screen.findByRole('article', { name: 'Episódio: Tensão única' });
    await user.click(within(card).getByRole('button', { name: 'Marcar como lido: Tensão única' }));

    await screen.findByRole('article', { name: 'Registro: Pensamento restante' });
    expect(screen.getByText('Não há mais registros de Tensão para ler. Mostrando todos os tipos.')).toBeInTheDocument();
  });
});
