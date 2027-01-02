import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, todayInAppZone } from '../features/activities/week';
import type { PracticeNote } from '../features/practice/practice-notes-api';
import { forgetAccountData } from '../features/auth/use-session';
import { renderRoute } from '../test/render';
import { fakeUser, server } from '../test/server';

// Registros de sessão no Consultório (DEC-193, DEC-196, DEC-200). Só dados fictícios.
const base = '*/api/practice';
const id = '00000000-0000-4000-8000-000000000435';
const path = `/consultorio/pacientes/${id}`;
const yesterday = addDays(todayInAppZone(), -1);
const password = 'senha-ficticia-435';
const error = (status: number, code: string, message: string) => HttpResponse.json({ error: { code, message } }, { status });
const lockedError = () => error(403, 'PRACTICE_NOTES_LOCKED', 'Digite a senha da sua conta para abrir os registros de sessão.');
const noContent = () => new HttpResponse(null, { status: 204 });

const note = (changes: Partial<PracticeNote> = {}): PracticeNote => ({
  id: 'registro-1', version: 1, revision: 1, status: 'DRAFT', kind: 'EVOLUCAO', occurredOn: yesterday, consultation: null,
  text: 'Texto fictício do rascunho.', finalizedAt: null, voidedAt: null, ...changes,
});
const consultation = { consultationId: 'consulta-1', startsAt: `${yesterday}T17:00:00Z`, endsAt: `${yesterday}T17:50:00Z` };

// A API de mentira, com a mesma regra da de verdade: trancada, nenhuma rota de registro responde.
let api: {
  unlocked: boolean; expiresInSeconds: number; notes: PracticeNote[]; sessionNotes: boolean; consultations: boolean;
  calls: string[]; bodies: unknown[]; offline: boolean; next: string | null;
};

beforeEach(() => {
  api = { unlocked: false, expiresInSeconds: 1800, notes: [], sessionNotes: true, consultations: true, calls: [], bodies: [], offline: false, next: null };
  const access = () => HttpResponse.json(api.unlocked
    ? { unlocked: true, expiresInSeconds: api.expiresInSeconds } : { unlocked: false, expiresInSeconds: 0 });
  // Anota a chamada e aplica a falta de internet e a tranca.
  const route = (name: string, answer: (request: Request) => Promise<Response> | Response, guarded = true) =>
    async ({ request }: { request: Request }) => {
      if (api.offline) return HttpResponse.error();
      api.calls.push(name);
      return guarded && !api.unlocked ? lockedError() : answer(request);
    };
  const read = async (request: Request) => { api.bodies.push(await request.json()); };
  server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({
      user: { ...fakeUser, profiles: { patient: false, therapist: true }, professionalKind: 'PSICOLOGIA', isPracticeInvited: true },
    })),
    http.get(base + '/privacy', () => api.offline ? HttpResponse.error()
      : HttpResponse.json({ version: '2026-12.21', title: 'Privacidade no Consultório', sections: [], accepted: true })),
    http.get(base + '/patients', () => HttpResponse.json({ patients: [{ id, name: 'Ana Fictícia', linkStatus: 'UNLINKED' }] })),
    http.get(base + '/patients/' + id, () => api.offline ? HttpResponse.error() : HttpResponse.json({
      id, name: 'Ana Fictícia', contact: null, observation: null, sessionFeeCents: null, linkStatus: 'UNLINKED', linkedPatientId: null,
      sessionNotes: api.sessionNotes,
    })),
    http.get(base + '/finance', ({ request }) => {
      const month = new URL(request.url).searchParams.get('month')!;
      return HttpResponse.json({
        month,
        entries: api.consultations && yesterday.startsWith(month) ? [{
          ...consultation, practicePatientId: id, name: 'Ana Fictícia', status: 'PENDING', amountCents: null, paidOn: null, method: null,
        }] : [],
        summary: { receivedCents: 0, pendingCents: 0, pendingWithoutAmount: 0, pendingCount: 0, paidCount: 0, waivedCount: 0 },
        openBalance: { count: 0, cents: 0, withoutAmount: 0, overdueCount: 0 },
      });
    }),
    http.get(base + '/notes-access', route('GET acesso', access, false)),
    http.put(base + '/notes-access', route('PUT acesso', access, false)),
    http.delete(base + '/notes-access', route('DELETE acesso', () => { api.unlocked = false; return noContent(); }, false)),
    http.post(base + '/notes-access', route('POST acesso', async (request) => {
      const body = await request.json() as { password: string };
      if (body.password !== password) return error(400, 'INVALID_PASSWORD', 'A senha não confere.');
      api.unlocked = true;
      return access();
    }, false)),
    http.get(base + `/patients/${id}/notes`, route('GET lista', (request) => new URL(request.url).search
      ? HttpResponse.json({ notes: [note({ id: 'registro-antigo', text: 'Registro mais antigo.' })], next: null })
      : HttpResponse.json({ notes: api.notes, next: api.next }))),
    http.post(base + `/patients/${id}/notes`, route('POST registro', async (request) => {
      await read(request);
      return HttpResponse.json(note({ id: 'registro-novo', revision: 1 }), { status: 201 });
    })),
    http.put(base + '/notes/:noteId', route('PUT registro', async (request) => { await read(request); return HttpResponse.json(note()); })),
    http.delete(base + '/notes/:noteId', route('DELETE registro', (request) => {
      api.bodies.push(new URL(request.url).search);
      api.notes = [];
      return noContent();
    })),
    http.post(base + '/notes/:noteId/corrections', route('POST correção', async (request) => {
      await read(request);
      return HttpResponse.json(note({ version: 2 }), { status: 201 });
    })),
    http.put(base + '/notes/:noteId/void', route('PUT anular', async (request) => { await read(request); return noContent(); })),
    http.get(base + '/notes/:noteId', route('GET registro', () => HttpResponse.json({
      ...api.notes[0], previousVersions: [{ ...note({ version: 1, text: 'Primeira versão fictícia.', finalizedAt: `${yesterday}T18:00:00Z` }) }],
    }))),
  );
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const section = () => screen.findByRole('region', { name: 'Registros da sessão' });
const count = (name: string) => api.calls.filter((call) => call === name).length;
const cachedText = (client: ReturnType<typeof renderRoute>['queryClient']) => JSON.stringify([
  client.getQueryCache().getAll().map(({ state }) => state.data),
  client.getMutationCache().getAll().map(({ state }) => [state.data, state.variables, (state.error as { config?: unknown } | null)?.config]),
]);

async function openNotes() {
  api.unlocked = true;
  const user = userEvent.setup();
  const view = renderRoute(path);
  await section();
  // A ficha, o acesso, a lista e as consultas: quatro respostas em sequência, que demoram com a máquina ocupada.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Novo registro' })).toBeEnabled(), { timeout: 8_000 });
  return { user, ...view };
}

async function writeNew(user: ReturnType<typeof userEvent.setup>, text = 'Anotação fictícia nova.') {
  await user.click(screen.getByRole('button', { name: 'Novo registro' }));
  const dialog = await screen.findByRole('dialog', { name: 'Novo registro' });
  await user.type(within(dialog).getByRole('textbox', { name: 'Registro' }), text);
  return dialog;
}

describe('abrir e trancar', () => {
  it('não aparece para quem não tem a área, nem pergunta nada à API', async () => {
    api.sessionNotes = false;
    renderRoute(path);
    expect(await screen.findByRole('heading', { name: 'Pagamentos' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Registros da sessão' })).not.toBeInTheDocument();
    expect(api.calls).toEqual([]);
  });

  it('com o aparelho barrado, diz como sair disso sem acusar o campo nem abrir o teclado (DEC-209)', async () => {
    const message = 'Foram muitas senhas erradas neste aparelho. Para tentar de novo, saia da conta e entre outra vez.';
    let answer = () => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    server.use(http.post(base + '/notes-access', async () => { await held; return error(429, 'PASSWORD_LOCKED', message); }));
    const user = userEvent.setup();
    renderRoute(path);
    const area = within(await section());
    const field = await area.findByLabelText('Sua senha');
    await user.type(field, password);
    await user.click(area.getByRole('button', { name: 'Abrir registros' }));
    // Desabilitado, o botão perderia o foco no navegador.
    const button = area.getByRole('button', { name: 'Abrindo…' });
    expect(button).toBeEnabled();
    answer();
    expect(await area.findByText(message)).toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(field).not.toBeInvalid();
    expect(field).toHaveValue('');
  });

  it('pede a senha antes de buscar registros, avisa quando ela não confere e abre com a certa', async () => {
    api.notes = [note()];
    const user = userEvent.setup();
    const { queryClient } = renderRoute(path);
    const area = within(await section());
    const field = await area.findByLabelText('Sua senha');
    await user.type(field, 'outra-senha');
    await user.click(area.getByRole('button', { name: 'Abrir registros' }));
    expect(await area.findByText('A senha não confere.')).toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(field).toHaveValue('');
    expect(count('GET lista')).toBe(0);
    await user.type(field, password);
    await user.click(area.getByRole('button', { name: 'Abrir registros' }));
    expect(await area.findByText('Texto fictício do rascunho.')).toBeInTheDocument();
    expect(area.queryByLabelText('Sua senha')).not.toBeInTheDocument();
    expect(area.getByRole('heading', { name: 'Registros da sessão' })).toHaveFocus();
    await waitFor(() => expect(cachedText(queryClient)).not.toContain(password));
  });

  it('Trancar cobre o texto, tira da memória e avisa a API', async () => {
    api.notes = [note()];
    const { user, queryClient } = await openNotes();
    expect(cachedText(queryClient)).toContain('Texto fictício');
    await user.click(screen.getByRole('button', { name: 'Trancar' }));
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument();
    expect(screen.queryByText('Texto fictício do rascunho.')).not.toBeInTheDocument();
    await waitFor(() => expect(count('DELETE acesso')).toBe(1));
    // Tocar em Trancar não conta como uso: não renova o tempo antes de fechar.
    expect(count('PUT acesso')).toBe(0);
    await waitFor(() => expect(cachedText(queryClient)).not.toContain('Texto fictício'));
    expect(await screen.findByText('Registros trancados.')).toBeInTheDocument();
  });

  it('sem internet, Trancar cobre na hora, não reabre sozinho e insiste quando a rede volta', async () => {
    const { user } = await openNotes();
    api.offline = true;
    await user.click(screen.getByRole('button', { name: 'Trancar' }));
    expect(await screen.findByText(/ainda não deu para confirmar com o Faísca/)).toBeInTheDocument();
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(screen.getByLabelText('Sua senha')).toBeInTheDocument();
    expect(api.unlocked).toBe(true);
    expect(screen.queryByText('Registros trancados.')).not.toBeInTheDocument();
    api.offline = false;
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(api.unlocked).toBe(false));
    await waitFor(() => expect(screen.queryByText(/ainda não deu para confirmar/)).not.toBeInTheDocument());
    expect(screen.getByLabelText('Sua senha')).toBeInTheDocument();
  });

  it('sem internet, continua insistindo em trancar mesmo que ela vá para outra tela', async () => {
    const { user, queryClient } = await openNotes();
    api.offline = true;
    await user.click(screen.getByRole('button', { name: 'Trancar' }));
    await screen.findByText(/ainda não deu para confirmar com o Faísca/);
    await user.click(screen.getByRole('link', { name: 'Financeiro' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Registros da sessão' })).not.toBeInTheDocument());
    // Nem o fim da sessão esquece o pedido: se a conta voltar, ele ainda precisa valer.
    act(() => forgetAccountData(queryClient));
    expect(queryClient.getQueryCache().getAll().map(({ queryKey }) => queryKey)).toContainEqual(['practice-notes', fakeUser.id, 'locking']);
    api.offline = false;
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(api.unlocked).toBe(false));
  });

  it('uma recusa ao trancar vale como fechado: não insiste nem diz que falta confirmar', async () => {
    const { user } = await openNotes();
    let asked = 0;
    server.use(http.delete(base + '/notes-access', () => { asked += 1; api.unlocked = false; return error(403, 'FORBIDDEN', 'Você não tem acesso.'); }));
    await user.click(screen.getByRole('button', { name: 'Trancar' }));
    expect(await screen.findByText('Registros trancados.')).toBeInTheDocument();
    act(() => { window.dispatchEvent(new Event('online')); });
    await act(() => new Promise((resolve) => { setTimeout(resolve, 50); }));
    expect(asked).toBe(1);
    expect(screen.queryByText(/ainda não deu para confirmar/)).not.toBeInTheDocument();
  });

  it('sair da conta com os registros abertos pede para trancar, se a conta voltar', async () => {
    const { queryClient } = await openNotes();
    api.offline = true;
    act(() => forgetAccountData(queryClient));
    expect(queryClient.getQueryData(['practice-notes', fakeUser.id, 'locking'])).toMatchObject({ pending: true, opened: false });
    api.offline = false;
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(api.unlocked).toBe(false));
  });

  it('fechados por outra janela, um aviso de uso atrasado não reabre', async () => {
    await openNotes();
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    let waiting = 0;
    server.use(http.put(base + '/notes-access', async () => {
      waiting += 1;
      await held;
      return HttpResponse.json({ unlocked: true, expiresInSeconds: 1800 });
    }));
    fireEvent.wheel(document.body);
    await waitFor(() => expect(waiting).toBe(1));
    const lists = count('GET lista');
    const channel = new BroadcastChannel('faisca:notes-locked');
    channel.postMessage(null);
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument();
    channel.close();
    release();
    await act(() => new Promise((resolve) => { setTimeout(resolve, 50); }));
    expect(screen.getByLabelText('Sua senha')).toBeInTheDocument();
    expect(count('GET lista')).toBe(lists);
  });

  it('não deixa a resposta de antes de trancar reabrir os registros', async () => {
    const { user } = await openNotes();
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    let waiting = 0;
    server.use(http.get(base + '/notes-access', async () => {
      waiting += 1;
      await held;
      return HttpResponse.json({ unlocked: true, expiresInSeconds: 1800 });
    }, { once: true }));
    act(() => { window.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => expect(waiting).toBe(1));
    const lists = count('GET lista');
    await user.click(screen.getByRole('button', { name: 'Trancar' }));
    await screen.findByText('Registros trancados.');
    release();
    await act(() => new Promise((resolve) => { setTimeout(resolve, 50); }));
    expect(screen.getByLabelText('Sua senha')).toBeInTheDocument();
    expect(count('GET lista')).toBe(lists);
  });

  it('depois de uma recusa, uma falha de rede não traz de volta o que estava coberto', async () => {
    const { user, queryClient } = await openNotes();
    await writeNew(user, 'Texto por salvar.');
    const check = () => act(() => queryClient.refetchQueries({ queryKey: ['practice-notes', fakeUser.id, 'access'] }));
    server.use(http.get(base + '/notes-access', () => error(403, 'FORBIDDEN', 'Você não tem acesso.'), { once: true }));
    await check();
    expect(await screen.findByText('Você não tem acesso.')).toBeInTheDocument();
    expect(screen.getByText(/ainda não foi salvo/)).toBeInTheDocument();
    api.offline = true;
    await check();
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('se a área fechar para a conta, a lista sai da tela na próxima chamada', async () => {
    api.notes = [note()];
    const { user } = await openNotes();
    const denied = () => error(403, 'FORBIDDEN', 'Você não tem acesso.');
    server.use(http.get(base + '/notes-access', denied), http.delete(base + '/notes/:noteId', denied));
    await user.click(screen.getByRole('button', { name: 'Apagar rascunho' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Apagar rascunho' }));
    await waitFor(() => expect(screen.queryByText('Texto fictício do rascunho.')).not.toBeInTheDocument());
  });

  it('tira a senha do campo e da memória quando a API não responde', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderRoute(path);
    const field = await screen.findByLabelText('Sua senha');
    api.offline = true;
    await user.type(field, password);
    await user.click(screen.getByRole('button', { name: 'Abrir registros' }));
    await waitFor(() => expect(field).toHaveValue(''));
    expect(within(await section()).getByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(cachedText(queryClient)).not.toContain(password));
  });

  it('conta o tempo mesmo que o relógio do aparelho seja atrasado', async () => {
    api.notes = [note()];
    await openNotes();
    const [now, mark] = [Date.now(), performance.now()];
    vi.spyOn(Date, 'now').mockReturnValue(now - 3600 * 1000);
    vi.spyOn(performance, 'now').mockReturnValue(mark + 1801 * 1000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument();
  });

  it('cobre o texto quando o tempo acaba, mesmo sem resposta da API', async () => {
    api.notes = [note()];
    await openNotes();
    expect(screen.getByText('Texto fictício do rascunho.')).toBeInTheDocument();
    api.offline = true;
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 1801 * 1000);
    fireEvent.pointerDown(document.body);
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument();
    expect(screen.queryByText('Texto fictício do rascunho.')).not.toBeInTheDocument();
    expect(screen.getByText('Os registros fecharam.')).toBeInTheDocument();
  });

  it('avisa que ela está usando no máximo uma vez por minuto, e nunca sem ela mexer', async () => {
    await openNotes();
    expect(count('PUT acesso')).toBe(0);
    for (let i = 0; i < 3; i += 1) fireEvent.wheel(document.body);
    fireEvent.keyDown(document.body, { key: 'a' });
    await waitFor(() => expect(count('PUT acesso')).toBe(1));
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 61_000);
    fireEvent.wheel(document.body);
    await waitFor(() => expect(count('PUT acesso')).toBe(2));
  });

  it('fecha quando a API responde que já fechou', async () => {
    api.notes = [note()];
    await openNotes();
    api.unlocked = false;
    fireEvent.pointerDown(document.body);
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument();
    expect(screen.queryByText('Texto fictício do rascunho.')).not.toBeInTheDocument();
  });

  it('mostra o aviso da API quando a área está indisponível', async () => {
    server.use(http.get(base + '/notes-access', () => error(503, 'PRACTICE_NOTES_UNAVAILABLE', 'Os registros estão indisponíveis agora.')));
    renderRoute(path);
    expect(await within(await section()).findByText('Os registros estão indisponíveis agora.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Sua senha')).not.toBeInTheDocument();
    expect(count('GET lista')).toBe(0);
  });
});

describe('escrever', () => {
  it('salva um rascunho com a consulta que ainda não tem registro', async () => {
    const { user, queryClient } = await openNotes();
    const dialog = await writeNew(user);
    expect(within(dialog).getByRole('combobox', { name: 'Consulta' })).toHaveValue('consulta-1');
    await user.click(within(dialog).getByRole('radio', { name: 'Reservado' }));
    expect(within(dialog).getByText('Registro documental seu. Fica fora da cópia para o paciente.')).toBeInTheDocument();
    const lists = count('GET lista');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar rascunho' }));
    expect(await screen.findByText('Rascunho salvo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo registro' })).toHaveFocus();
    expect(api.bodies).toEqual([{ kind: 'RESERVADO', text: 'Anotação fictícia nova.', consultationId: 'consulta-1' }]);
    await waitFor(() => expect(count('GET lista')).toBe(lists + 1));
    await waitFor(() => expect(cachedText(queryClient)).not.toContain('Anotação fictícia nova.'));
  });

  it('sem consulta, pede o dia do atendimento', async () => {
    api.consultations = false;
    const { user } = await openNotes();
    const dialog = await writeNew(user);
    const day = within(dialog).getByLabelText('Dia do atendimento');
    fireEvent.change(day, { target: { value: addDays(todayInAppZone(), 1) } });
    await user.click(within(dialog).getByRole('button', { name: 'Salvar rascunho' }));
    expect(within(dialog).getByText('Escolha uma data até hoje.')).toBeInTheDocument();
    await waitFor(() => expect(day).toHaveFocus());
    fireEvent.change(day, { target: { value: yesterday } });
    await user.click(within(dialog).getByRole('button', { name: 'Salvar rascunho' }));
    expect(await screen.findByText('Rascunho salvo.')).toBeInTheDocument();
    expect(api.bodies).toEqual([{ kind: 'EVOLUCAO', text: 'Anotação fictícia nova.', occurredOn: yesterday }]);
  });

  it('finaliza só depois da confirmação e, se falhar no meio, continua no mesmo rascunho', async () => {
    const { user } = await openNotes();
    const dialog = await writeNew(user);
    await user.click(within(dialog).getByRole('button', { name: 'Finalizar' }));
    expect(within(dialog).getByText(/não pode ser editado nem apagado/)).toHaveFocus();
    expect(api.bodies).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Voltar ao texto' }));
    expect(within(dialog).getByRole('textbox', { name: 'Registro' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Finalizar' }));
    server.use(http.put(base + '/notes/:noteId', () => error(500, 'INTERNAL_ERROR', 'Não foi possível salvar o registro.'), { once: true }));
    await user.click(within(dialog).getByRole('button', { name: 'Finalizar' }));
    expect(await within(dialog).findByText('Não foi possível salvar o registro.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Finalizar' }));
    expect(await screen.findByText('Registro finalizado.')).toBeInTheDocument();
    expect(count('POST registro')).toBe(1);
    expect(api.bodies.at(-1)).toEqual({
      kind: 'EVOLUCAO', text: 'Anotação fictícia nova.', consultationId: 'consulta-1', revision: 1, finalize: true,
    });
  });

  it('guarda o que não foi salvo quando os registros trancam, e devolve ao abrir de novo', async () => {
    const { user, queryClient } = await openNotes();
    const dialog = await writeNew(user, 'Ainda sem salvar.');
    api.unlocked = false;
    await user.click(within(dialog).getByRole('button', { name: 'Salvar rascunho' }));
    const field = await screen.findByLabelText('Sua senha');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Ainda sem salvar.');
    expect(screen.getByText(/ainda não foi salvo.*volta quando você abrir os registros e se perde se você sair da conta\.$/)).toBeInTheDocument();
    // Editar a ficha levaria o texto junto: pergunta antes.
    await user.click(screen.getByRole('button', { name: 'Editar ficha' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Sair sem salvar?' })).getByRole('button', { name: 'Continuar preenchendo' }));
    await user.type(field, password);
    await user.click(screen.getByRole('button', { name: 'Abrir registros' }));
    const again = await screen.findByRole('dialog', { name: 'Novo registro' });
    expect(within(again).getByRole('textbox', { name: 'Registro' })).toHaveValue('Ainda sem salvar.');
    expect(cachedText(queryClient)).not.toContain(password);
  });

  it('avisa para copiar o texto quando o registro mudou por fora, e o tira da memória ao desistir', async () => {
    api.notes = [note()];
    const { user, queryClient } = await openNotes();
    server.use(http.put(base + '/notes/:noteId', () => error(409, 'PRACTICE_NOTE_CHANGED', 'Este registro mudou em outro lugar.')));
    await user.click(screen.getByRole('button', { name: 'Continuar escrevendo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Continuar registro' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Registro' }), ' Mais isto.');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar rascunho' }));
    expect(await within(dialog).findByText(/copie o texto antes de fechar/)).toBeInTheDocument();
    expect(cachedText(queryClient)).toContain('Mais isto.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await user.click(await screen.findByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar escrevendo' })).toHaveFocus());
    await waitFor(() => expect(cachedText(queryClient)).not.toContain('Mais isto.'));
  });

  it('se fecharem no meio de um salvamento, a janela volta ainda salvando, sem criar outro rascunho', async () => {
    const { user } = await openNotes();
    const dialog = await writeNew(user, 'Salvando devagar.');
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    let created = 0;
    server.use(http.post(base + `/patients/${id}/notes`, async () => {
      created += 1;
      await held;
      return HttpResponse.json(note({ id: 'registro-novo' }), { status: 201 });
    }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar rascunho' }));
    await waitFor(() => expect(created).toBe(1));
    const channel = new BroadcastChannel('faisca:notes-locked');
    channel.postMessage(null);
    await user.type(await screen.findByLabelText('Sua senha'), password);
    channel.close();
    await user.click(screen.getByRole('button', { name: 'Abrir registros' }));
    const again = await screen.findByRole('dialog', { name: 'Novo registro' });
    expect(within(again).getByRole('textbox', { name: 'Registro' })).toBeDisabled();
    release();
    expect(await screen.findByText('Rascunho salvo.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(created).toBe(1);
  });

  it('tranca de dentro da janela e devolve o texto depois da senha', async () => {
    const { user } = await openNotes();
    const dialog = await writeNew(user, 'Escrito antes de trancar.');
    await user.click(within(dialog).getByRole('button', { name: 'Trancar registros' }));
    await user.type(await screen.findByLabelText('Sua senha'), password);
    await waitFor(() => expect(count('DELETE acesso')).toBe(1));
    await user.click(screen.getByRole('button', { name: 'Abrir registros' }));
    expect(within(await screen.findByRole('dialog', { name: 'Novo registro' })).getByRole('textbox', { name: 'Registro' }))
      .toHaveValue('Escrito antes de trancar.');
  });

  it('não perde o texto quando as conferências automáticas falham', async () => {
    const { user, queryClient } = await openNotes();
    const dialog = await writeNew(user, 'Texto que fica.');
    api.offline = true;
    await act(() => queryClient.refetchQueries({ queryKey: ['practice'] }));
    await act(() => queryClient.refetchQueries({ queryKey: ['practice-notes', fakeUser.id, 'access'] }));
    expect(within(dialog).getByRole('textbox', { name: 'Registro' })).toHaveValue('Texto que fica.');
  });

  it('pergunta antes de fechar com texto não salvo', async () => {
    const { user } = await openNotes();
    const dialog = await writeNew(user);
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Sair sem salvar?' })).getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.bodies).toEqual([]);
  });
});

describe('a lista', () => {
  it('traz os registros anteriores e leva o foco ao primeiro deles', async () => {
    api.notes = [note()];
    api.next = 'pagina-2';
    const { user } = await openNotes();
    const more = screen.getByRole('button', { name: 'Ver registros anteriores' });
    server.use(http.get(base + `/patients/${id}/notes`, () => error(500, 'INTERNAL_ERROR', 'Não deu para carregar agora.'), { once: true }));
    await user.click(more);
    expect(await screen.findByText('Não deu para carregar agora.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo registro' })).toBeEnabled();
    await user.click(more);
    const older = (await screen.findByText('Registro mais antigo.')).closest('li')!;
    await waitFor(() => expect(within(older).getByRole('heading')).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Ver registros anteriores' })).not.toBeInTheDocument();
  });

  it('apaga o rascunho com a revisão que está na tela', async () => {
    api.notes = [note({ revision: 3 })];
    const { user } = await openNotes();
    await user.click(screen.getByRole('button', { name: 'Apagar rascunho' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apagar rascunho' });
    await user.click(within(dialog).getByRole('button', { name: 'Apagar rascunho' }));
    expect(await screen.findByText('Rascunho apagado.')).toBeInTheDocument();
    expect(await screen.findByText('Nenhum registro nesta ficha.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Registros da sessão' })).toHaveFocus();
    expect(api.bodies).toEqual(['?revision=3']);
  });

  it('corrige, mostra as versões anteriores e anula o finalizado, sem oferecer edição nem exclusão', async () => {
    api.notes = [note({ status: 'FINAL', version: 2, finalizedAt: `${yesterday}T20:00:00Z`, text: 'Texto final fictício.' })];
    const { user } = await openNotes();
    expect(screen.getByText(/^Corrigido em/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apagar rascunho' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continuar escrevendo' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ver versões anteriores' }));
    const versions = await screen.findByRole('dialog', { name: 'Versões anteriores' });
    expect(await within(versions).findByText('Primeira versão fictícia.')).toBeInTheDocument();
    await user.click(within(versions).getByRole('button', { name: 'Fechar' }));

    await user.click(screen.getByRole('button', { name: 'Corrigir' }));
    const editor = await screen.findByRole('dialog', { name: 'Corrigir registro' });
    expect(within(editor).queryByRole('button', { name: 'Salvar rascunho' })).not.toBeInTheDocument();
    const text = within(editor).getByRole('textbox', { name: 'Registro' });
    await user.clear(text);
    await user.type(text, 'Texto corrigido.');
    await user.click(within(editor).getByRole('button', { name: 'Salvar correção' }));
    expect(await screen.findByText('Correção salva.')).toBeInTheDocument();
    expect(within(screen.getByText('Texto final fictício.').closest('li')!).getByRole('heading')).toHaveFocus();
    expect(api.bodies).toEqual([{ kind: 'EVOLUCAO', text: 'Texto corrigido.', occurredOn: yesterday, version: 2 }]);

    await user.click(screen.getByRole('button', { name: 'Anular' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Anular registro' })).getByRole('button', { name: 'Anular registro' }));
    expect(await screen.findByText('Registro anulado.')).toBeInTheDocument();
    expect(api.bodies.at(-1)).toEqual({ version: 2 });
  });

  it('avisa quando um texto não abre e não oferece mexer nele; o anulado só se consulta', async () => {
    api.notes = [note({ text: null }), note({ id: 'registro-2', status: 'VOID', voidedAt: `${yesterday}T21:00:00Z`, finalizedAt: `${yesterday}T20:00:00Z` })];
    await openNotes();
    expect(screen.getByText(/não abriu, mas continua guardado/)).toBeInTheDocument();
    expect(screen.getByText(/^Anulado em/)).toBeInTheDocument();
    for (const name of ['Continuar escrevendo', 'Apagar rascunho', 'Corrigir', 'Anular']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });
});

describe('na Agenda', () => {
  const agenda = (noteStatus?: string) => server.use(http.get(base + '/consultations', () => HttpResponse.json({ consultations: [{
    id: 'consulta-1', revision: 0, startsAt: consultation.startsAt, endsAt: consultation.endsAt, frequency: null, name: 'Ana Fictícia',
    status: 'PRIVATE', noteStatus,
  }] })));

  it('lembra da consulta sem registro e leva até a janela de escrever, já com ela', async () => {
    agenda('NONE');
    const user = userEvent.setup();
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Período anterior' }));
    await user.click(await screen.findByRole('button', { name: /Ana Fictícia.*Sem registro de sessão/ }));
    await user.click(await screen.findByRole('link', { name: 'Escrever registro' }));
    expect(await section()).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Registros da sessão' })).toHaveFocus();
    await user.type(await screen.findByLabelText('Sua senha'), password);
    await user.click(screen.getByRole('button', { name: 'Abrir registros' }));
    const dialog = await screen.findByRole('dialog', { name: 'Novo registro' });
    expect(within(dialog).getByRole('combobox', { name: 'Consulta' })).toHaveValue('consulta-1');
  });

  it('não leva a uma ficha arquivada, que não recebe registro', async () => {
    agenda('DRAFT');
    server.use(http.get(base + '/patients', () => HttpResponse.json({ patients: [] })));
    const user = userEvent.setup();
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Período anterior' }));
    await user.click(await screen.findByRole('button', { name: /Ana Fictícia.*Registro em rascunho/ }));
    expect(await screen.findByText(/A ficha está arquivada/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Continuar registro' })).not.toBeInTheDocument();
  });

  it('não lembra de nada com o registro finalizado nem para quem não tem a área', async () => {
    agenda('FINAL');
    const user = userEvent.setup();
    const view = renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Período anterior' }));
    await screen.findByRole('button', { name: /Ana Fictícia/ });
    expect(screen.queryByText('Sem registro de sessão')).not.toBeInTheDocument();
    view.unmount();
    agenda();
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Período anterior' }));
    await user.click(await screen.findByRole('button', { name: /Ana Fictícia/ }));
    expect(await screen.findByRole('region', { name: 'Pagamento' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Registro da sessão' })).not.toBeInTheDocument();
  });
});

describe('a conferência do acesso ao Consultório', () => {
  it('uma falha passageira não fecha a tela nem para a conferência, e uma recusa fecha', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderRoute('/consultorio/financeiro');
    const shown = () => screen.queryByRole('navigation', { name: 'Consultório' });
    await waitFor(() => expect(shown()).toBeInTheDocument());
    let answer = () => HttpResponse.error() as Response;
    let asked = 0;
    server.use(http.get(base + '/privacy', () => { asked += 1; return answer(); }));
    await act(() => vi.advanceTimersByTimeAsync(31_000));
    await waitFor(() => expect(asked).toBe(1));
    expect(screen.queryByText('O convite foi retirado.')).not.toBeInTheDocument();
    answer = () => error(403, 'FORBIDDEN', 'O convite foi retirado.');
    await act(() => vi.advanceTimersByTimeAsync(31_000));
    expect(await screen.findByText('O convite foi retirado.')).toBeInTheDocument();
  });
});
