import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Activity } from '../features/activities/activities-api';
import { SHARED_AREAS, type PatientLink, type SharedArea } from '../features/links/links-api';
import type { ReadReceipt } from '../features/read-receipts/use-read-receipts';
import type { PatientSummary } from '../features/therapist/therapist-api';
import type { UnreadResponse } from '../features/therapist/read-marks-api';
import { renderRoute } from '../test/render';
import { fakeActivity, fakeAgenda, fakeUser, loggedIn, server } from '../test/server';

// Destacar uma atividade para a profissional (DEC-147, #196). Dados fictícios (regra 5).
// "Hoje": quinta, 24/09/2026.
const TODAY = '2026-09-24';
const PATIENT_ID = '00000000-0000-4000-8000-00000000000a';
const BASE = `*/api/therapist/patients/${PATIENT_ID}`;
const MARKS = `*/api/therapist/read-marks/${PATIENT_ID}`;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-09-24T18:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

const done = (overrides: Partial<Activity> = {}) =>
  fakeActivity({
    name: 'Caminhada no parque',
    activityDate: TODAY,
    status: 'CONCLUIDA',
    wantBefore: 3,
    pleasure: 7,
    achievement: 6,
    observation: 'Fui cansado e voltei mais leve.',
    photosOpen: false,
    ...overrides,
  });

function link(sharedAreas: SharedArea[]): PatientLink {
  return {
    id: '00000000-0000-4000-8000-0000000000c1',
    method: 'CODE',
    createdAt: '2026-09-01T15:00:00Z',
    seen: true,
    kind: 'PSICOLOGIA',
    sharedAreas,
    readReceipts: 'ON',
    therapist: { name: 'Tereza Fictícia', email: 'tereza@faisca.test', avatarVersion: null, councilNumber: null },
  };
}

// A API do paciente: as atividades, o vínculo e as leituras visíveis. Guarda os destaques gravados.
function patientApi({
  activity,
  sharedAreas = ['ACTIVITIES'] as SharedArea[],
  receipts = [] as ReadReceipt[],
  professionals = 1,
}: {
  activity: Activity;
  sharedAreas?: SharedArea[];
  receipts?: ReadReceipt[];
  professionals?: 1 | 2;
}) {
  const writes: unknown[] = [];
  let current = activity;
  // Destacar de novo esconde a leitura antiga (DEC-147), como faz a API.
  let visibleReceipts = receipts;
  const links = professionals === 1
    ? [link(sharedAreas)]
    : [link(sharedAreas), { ...link(sharedAreas), id: '00000000-0000-4000-8000-0000000000c2', kind: 'PSIQUIATRIA' as const }];
  server.use(
    loggedIn,
    http.get('*/api/activities', () => HttpResponse.json({ activities: [current] })),
    http.get('*/api/link', () => HttpResponse.json({ links, link: links[0], invite: null, code: null })),
    http.get('*/api/read-receipts', () => HttpResponse.json({ receipts: visibleReceipts })),
    http.put('*/api/activities/:id/read-request', async ({ request }) => {
      const body = (await request.json()) as { requested: boolean };
      writes.push(body);
      if (body.requested) visibleReceipts = [];
      current = { ...current, readRequestedAt: body.requested ? '2026-09-24T18:00:00.000Z' : null };
      return HttpResponse.json({ activity: current });
    }),
  );
  return writes;
}

describe('paciente: destacar no cartão da atividade', () => {
  it('destaca uma concluída, mostra a etiqueta e avisa; depois tira o destaque', async () => {
    const writes = patientApi({ activity: done() });
    const user = userEvent.setup();
    renderRoute('/registros');

    const card = await screen.findByRole('article', { name: 'Caminhada no parque' });
    await user.click(within(card).getByRole('button', { name: 'Destacar para a profissional: Caminhada no parque' }));

    await waitFor(() => expect(writes).toEqual([{ requested: true }]));
    expect(await within(card).findByText('Destacada')).toBeInTheDocument();
    expect(within(card).getByText('Destacada. Ela vai ver esta atividade em Para ler.', { selector: '[role="status"]' })).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Tirar destaque: Caminhada no parque' }));
    await waitFor(() => expect(writes).toEqual([{ requested: true }, { requested: false }]));
    expect(await within(card).findByRole('button', { name: /^Destacar para a profissional/ })).toBeInTheDocument();
    expect(within(card).getByText('Destaque tirado.', { selector: '[role="status"]' })).toBeInTheDocument();
  });

  it('sem profissional que veja as atividades, o botão não aparece', async () => {
    patientApi({ activity: done(), sharedAreas: ['THOUGHT_RECORDS'] });
    renderRoute('/registros');

    const card = await screen.findByRole('article', { name: 'Caminhada no parque' });
    // Espera o vínculo chegar antes de conferir que o botão não aparece.
    await waitFor(() => expect(within(card).queryByRole('button', { name: /Destacar/ })).toBeNull());
    expect(within(card).queryByText('Destacada')).toBeNull();
  });

  it('lida pela psicóloga: mostra a leitura e "Destacar de novo", que grava de novo', async () => {
    const activity = done({ readRequestedAt: '2026-09-22T12:00:00.000Z' });
    const writes = patientApi({
      activity,
      receipts: [{ type: 'ACTIVITY', id: activity.id, readAt: '2026-09-23T15:00:00.000Z', kind: 'PSICOLOGIA' }],
    });
    const user = userEvent.setup();
    renderRoute('/registros');

    const card = await screen.findByRole('article', { name: 'Caminhada no parque' });
    expect(await within(card).findByText('Lido pela sua psicóloga em 23/09')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Destacar de novo: Caminhada no parque' }));

    await waitFor(() => expect(writes).toEqual([{ requested: true }]));
    expect(within(card).getByText('Destacada de novo.', { selector: '[role="status"]' })).toBeInTheDocument();
    // O "Destacar de novo" some com a leitura antiga: o foco volta para o botão principal.
    await waitFor(() => expect(within(card).queryByRole('button', { name: /^Destacar de novo/ })).toBeNull());
    expect(within(card).getByRole('button', { name: 'Tirar destaque: Caminhada no parque' })).toHaveFocus();
  });

  it('com duas profissionais que veem as atividades, o aviso fala das duas', async () => {
    patientApi({ activity: done(), professionals: 2 });
    const user = userEvent.setup();
    renderRoute('/registros');

    const card = await screen.findByRole('article', { name: 'Caminhada no parque' });
    await user.click(await within(card).findByRole('button', { name: /^Destacar para a profissional/ }));

    await waitFor(() =>
      expect(within(card).getByText('Destacada. Elas vão ver esta atividade em Para ler.', { selector: '[role="status"]' })).toBeInTheDocument(),
    );
  });

  it('se o destaque não for gravado, avisa no cartão', async () => {
    patientApi({ activity: done() });
    server.use(http.put('*/api/activities/:id/read-request', () => HttpResponse.json({}, { status: 500 })));
    const user = userEvent.setup();
    renderRoute('/registros');

    const card = await screen.findByRole('article', { name: 'Caminhada no parque' });
    await user.click(within(card).getByRole('button', { name: /^Destacar para a profissional/ }));

    expect(await within(card).findByRole('alert')).toHaveTextContent('Não deu para salvar o destaque agora.');
  });
});

// A visão da profissional: a aba Atividades e o "Para ler".
const therapist = { ...fakeUser, profiles: { patient: false, therapist: true } };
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

const emptyUnread: UnreadResponse = {
  thoughtRecords: [],
  tensionEpisodes: [],
  actions: [],
  aboutMe: [],
  planEntries: [],
  tasks: [],
  activities: [],
  counts: { thoughtRecords: 0, tensionEpisodes: 0, actions: 0, aboutMe: 0, planEntries: 0, tasks: 0, activities: 0 },
};

function therapistApi({ activities = [] as Activity[], unread = emptyUnread } = {}) {
  const writes: unknown[] = [];
  server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({ user: therapist })),
    http.get(BASE, () => HttpResponse.json(summary)),
    http.get(`${BASE}/cycle`, () => HttpResponse.json({ today: TODAY, cycle: null })),
    http.get(`${BASE}/appointments`, () => HttpResponse.json(fakeAgenda())),
    http.get(`${BASE}/activities`, () => HttpResponse.json({ activities })),
    http.get(`${BASE}/unread`, () => HttpResponse.json(unread)),
    http.put(MARKS, async ({ request }) => {
      const body = (await request.json()) as { items: unknown[] };
      writes.push(body);
      return HttpResponse.json({ marked: body.items.length, readAt: '2026-09-24T18:00:00.000Z' });
    }),
  );
  return writes;
}

describe('profissional: a atividade destacada', () => {
  it('na aba Atividades: etiqueta com o nome e "Marcar como lido"; a sem destaque não tem nada disso', async () => {
    const highlighted = done({ readRequestedAt: '2026-09-24T12:00:00.000Z', readStatus: 'NAO_LIDO', readAt: null });
    const plain = done({ name: 'Leitura antes de dormir', readStatus: null, readAt: null });
    const writes = therapistApi({ activities: [highlighted, plain] });
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?semana=2026-09-21`);

    const card = await screen.findByRole('article', { name: 'Caminhada no parque' });
    expect(within(card).getByText('Paula destacou para você')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Marcar como lido: Caminhada no parque' }));
    await waitFor(() => expect(writes).toEqual([{ items: [{ type: 'ACTIVITY', id: highlighted.id }] }]));

    const other = screen.getByRole('article', { name: 'Leitura antes de dormir' });
    expect(within(other).queryByText(/destacou para você/)).toBeNull();
    expect(within(other).queryByRole('button', { name: /Marcar como/ })).toBeNull();
  });

  it('"Marcar todos como lidos" na aba Atividades marca só as destacadas', async () => {
    const first = done({ readRequestedAt: '2026-09-24T12:00:00.000Z', readStatus: 'NAO_LIDO', readAt: null });
    const second = done({ name: 'Almoço com a família', readRequestedAt: '2026-09-24T12:00:00.000Z', readStatus: 'NAO_LIDO', readAt: null });
    const plain = done({ name: 'Leitura antes de dormir', readStatus: null, readAt: null });
    const writes = therapistApi({ activities: [first, second, plain] });
    const user = userEvent.setup();
    renderRoute(`/pacientes/${PATIENT_ID}?semana=2026-09-21`);

    await user.click(await screen.findByRole('button', { name: 'Marcar todos como lidos (2)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Marcar 2 registros como lidos?' });
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como lidos' }));

    await waitFor(() =>
      expect(writes).toEqual([{ items: [{ type: 'ACTIVITY', id: first.id }, { type: 'ACTIVITY', id: second.id }] }]),
    );
  });

  it('o cartão do topo conta as destacadas no plural', async () => {
    therapistApi({ unread: { ...emptyUnread, counts: { ...emptyUnread.counts, activities: 2 } } });
    renderRoute(`/pacientes/${PATIENT_ID}?semana=2026-09-21`);

    expect(await screen.findByText('2 atividades destacadas')).toBeInTheDocument();
  });

  it('destacada de novo depois da leitura: o selo diz isso', async () => {
    const activity = done({
      readRequestedAt: '2026-09-24T12:00:00.000Z',
      readStatus: 'ATUALIZADO',
      readAt: '2026-09-23T15:00:00.000Z',
    });
    therapistApi({ activities: [activity] });
    renderRoute(`/pacientes/${PATIENT_ID}?semana=2026-09-21`);

    const card = await screen.findByRole('article', { name: 'Caminhada no parque' });
    expect(within(card).getByText('Destacada de novo depois que você leu')).toBeInTheDocument();
  });

  it('entra no "Para ler", no cartão do topo e no número da aba', async () => {
    const activity = done({ readRequestedAt: '2026-09-24T12:00:00.000Z', readStatus: 'NAO_LIDO', readAt: null });
    therapistApi({
      activities: [activity],
      unread: { ...emptyUnread, activities: [{ ...activity, readStatus: 'NAO_LIDO', readAt: null }], counts: { ...emptyUnread.counts, activities: 1 } },
    });
    renderRoute(`/pacientes/${PATIENT_ID}?semana=2026-09-21`);

    expect(await screen.findByText('1 atividade destacada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Atividades, 1 para ler/ })).toBeInTheDocument();
  });

  it('a visão "Para ler" traz a atividade com a área e o dia', async () => {
    const activity = done({ readRequestedAt: '2026-09-24T12:00:00.000Z', readStatus: 'NAO_LIDO', readAt: null });
    therapistApi({
      unread: { ...emptyUnread, activities: [{ ...activity, readStatus: 'NAO_LIDO', readAt: null }], counts: { ...emptyUnread.counts, activities: 1 } },
    });
    renderRoute(`/pacientes/${PATIENT_ID}?aba=para-ler`);

    const card = await screen.findByRole('article', { name: 'Caminhada no parque' });
    expect(within(card).getByText('Paula destacou para você')).toBeInTheDocument();
    expect(screen.getByText(/^Atividade · /)).toBeInTheDocument();
  });
});
