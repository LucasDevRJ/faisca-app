import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { todayInAppZone } from '../features/activities/week';
import type { PracticeFinanceEntry } from '../features/practice/practice-finance-api';
import type { Task } from '../features/tasks/tasks-api';
import { renderRoute } from '../test/render';
import { fakeUser, loggedIn, server } from '../test/server';

// A pergunta antes de fechar uma janela com algo não salvo (DEC-191). Dados fictícios (regra 5).
const question = () => screen.findByRole('dialog', { name: 'Sair sem salvar?' });
const noQuestion = () => expect(screen.queryByRole('dialog', { name: 'Sair sem salvar?' })).not.toBeInTheDocument();
const stay = async () => fireEvent.click(within(await question()).getByRole('button', { name: 'Continuar preenchendo' }));
const leave = async () => fireEvent.click(within(await question()).getByRole('button', { name: 'Sair sem salvar' }));

// O Esc do navegador: dispara "cancel" e, se ninguém impedir, fecha a janela.
function pressEsc(dialog: HTMLElement) {
  if (fireEvent(dialog, new Event('cancel', { cancelable: true }))) (dialog as HTMLDialogElement).close();
}

function closingTabAsks() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

const task: Task = {
  id: '00000000-0000-4000-8000-0000000000a1', title: 'Reflexão fictícia', description: 'Refletir sobre uma situação fictícia.',
  agreedWith: null, agreedLinkId: null, responseStatus: null, responseText: null, respondedAt: null, responseDeadline: null,
  responseEditable: true, createdAt: '2026-09-20T12:00:00.000Z', updatedAt: '2026-09-20T12:00:00.000Z',
};

describe('janelas do paciente', () => {
  beforeEach(() => server.use(loggedIn, http.get('*/api/tasks', () => HttpResponse.json({ tasks: [task] }))));

  async function openTask() {
    const user = userEvent.setup();
    const { router } = renderRoute('/tarefas');
    const opener = await screen.findByRole('button', { name: 'Nova tarefa' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Nova tarefa' });
    return { user, router, opener, dialog, field: within(dialog).getByLabelText('O que ficou combinado?') };
  }

  it('sem mudança, Cancelar e Esc fecham direto e o foco volta a quem abriu', async () => {
    const { user, opener, dialog } = await openTask();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(dialog).not.toBeInTheDocument();
    noQuestion();
    await waitFor(() => expect(opener).toHaveFocus());

    await user.click(opener);
    pressEsc(screen.getByRole('dialog', { name: 'Nova tarefa' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('com algo escrito, Cancelar pergunta: continuar mantém o texto e sair fecha a janela', async () => {
    const { user, router, opener, dialog, field } = await openTask();
    fireEvent.change(field, { target: { value: 'Texto fictício' } });
    expect(closingTabAsks()).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await stay();
    noQuestion();
    expect(field).toHaveValue('Texto fictício');
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await leave();
    expect(dialog).not.toBeInTheDocument();
    noQuestion();
    expect(router.state.location.pathname).toBe('/tarefas');
    await waitFor(() => expect(opener).toHaveFocus());
    expect(closingTabAsks()).toBe(false);
  });

  it('o Esc também pergunta, e a janela continua aberta mesmo se o navegador a fechar à força', async () => {
    const { dialog, field } = await openTask();
    fireEvent.change(field, { target: { value: 'Texto fictício' } });
    pressEsc(dialog);
    await stay();
    expect(dialog).toHaveAttribute('open');

    // Segundo Esc seguido no Chrome: fecha sem passar pelo "cancel".
    (dialog as HTMLDialogElement).close();
    await stay();
    expect(dialog).toHaveAttribute('open');
    expect(field).toHaveValue('Texto fictício');
  });

  it('o Voltar do navegador pergunta com a janela aberta', async () => {
    const { router, dialog, field } = await openTask();
    fireEvent.change(field, { target: { value: 'Texto fictício' } });
    void router.navigate('/registros');
    await stay();
    expect(router.state.location.pathname).toBe('/tarefas');
    expect(dialog).toBeInTheDocument();
  });

  it.each([false, true])('Esc em "Relacionar registro" fecha só o seletor (formulário preenchido: %s)', async (filled) => {
    const { user, dialog, field } = await openTask();
    if (filled) fireEvent.change(field, { target: { value: 'Texto fictício' } });
    await user.click(within(dialog).getByRole('button', { name: /Relacionar registro/ }));
    pressEsc(await screen.findByRole('dialog', { name: 'Relacionar registro' }));
    expect(screen.queryByRole('dialog', { name: 'Relacionar registro' })).not.toBeInTheDocument();
    noQuestion();
    expect(dialog).toBeInTheDocument();
    expect(field).toHaveValue(filled ? 'Texto fictício' : '');
  });

  it('se o salvamento termina com a pergunta aberta, ela some', async () => {
    let finish = () => {};
    const waiting = new Promise<void>((resolve) => { finish = resolve; });
    server.use(http.post('*/api/tasks', async () => {
      await waiting;
      return HttpResponse.json({ task }, { status: 201 });
    }));
    const { user, dialog, field } = await openTask();
    fireEvent.change(field, { target: { value: 'Texto fictício' } });
    await user.click(within(dialog).getByRole('button', { name: 'Salvar tarefa' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await question();
    finish();
    expect(await screen.findByText('Tarefa salva.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('salvar não pergunta', async () => {
    server.use(http.post('*/api/tasks', () => HttpResponse.json({ task }, { status: 201 })));
    const { user, dialog, field } = await openTask();
    fireEvent.change(field, { target: { value: 'Texto fictício' } });
    await user.click(within(dialog).getByRole('button', { name: 'Salvar tarefa' }));
    expect(await screen.findByText('Tarefa salva.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['/tarefas', /^Responder/, 'Responder à tarefa', 'Sua resposta (obrigatória)', 'Texto fictício'],
    ['/registros', 'Nova atividade', 'Nova atividade', 'O que você vai fazer (ou fez)?', 'Texto fictício'],
    ['/consultas', 'Nova consulta avulsa', 'Nova consulta avulsa', 'Hora', '18:30'],
  ])('%s: a janela pergunta depois de preenchida', async (path, open, title, label, value) => {
    const user = userEvent.setup();
    renderRoute(path);
    await user.click((await screen.findAllByRole('button', { name: open }))[0]!);
    const dialog = screen.getByRole('dialog', { name: title });
    fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await leave();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('mural da profissional', () => {
  const notice = { id: 'aviso', body: 'Aviso fictício.', createdAt: '2026-10-20T15:00:00.000Z', updatedAt: '2026-10-20T15:00:00.000Z' };
  beforeEach(() => server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } })),
    http.get('*/api/therapist/notices', () => HttpResponse.json({ notices: [notice] })),
  ));

  it('o aviso novo protege a saída da página, mas não faz a janela de editar perguntar à toa', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/mural');
    const draft = await screen.findByRole('textbox', { name: 'Aviso' });
    fireEvent.change(draft, { target: { value: 'Rascunho fictício' } });

    await user.click(await screen.findByRole('button', { name: /^Editar o aviso/ }));
    const dialog = screen.getByRole('dialog', { name: 'Editar aviso' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    noQuestion();
    expect(dialog).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: '‹ Meus pacientes' }));
    await stay();
    expect(router.state.location.pathname).toBe('/mural');
    expect(draft).toHaveValue('Rascunho fictício');
  });

  it('editar um aviso pergunta depois da mudança', async () => {
    const user = userEvent.setup();
    renderRoute('/mural');
    await user.click(await screen.findByRole('button', { name: /^Editar o aviso/ }));
    const dialog = screen.getByRole('dialog', { name: 'Editar aviso' });
    fireEvent.change(within(dialog).getByLabelText('Aviso'), { target: { value: 'Aviso mudado.' } });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await leave();
    expect(dialog).not.toBeInTheDocument();
  });
});

describe('Consultório', () => {
  const month = todayInAppZone().slice(0, 7);
  const entry: PracticeFinanceEntry = {
    consultationId: 'consulta-1', startsAt: `${month}-01T17:00:00Z`, endsAt: `${month}-01T17:50:00Z`, practicePatientId: 'lia',
    name: 'Lia Fictícia', status: 'PENDING', amountCents: 15000, paidOn: null, method: null,
  };
  const names: Record<string, string> = { lia: 'Lia Fictícia', rui: 'Rui Fictício' };
  beforeEach(() => server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({
      user: { ...fakeUser, profiles: { patient: false, therapist: true }, professionalKind: 'PSICOLOGIA', isPracticeInvited: true },
    })),
    http.get('*/api/practice/privacy', () => HttpResponse.json({ version: '1', title: 'Privacidade', sections: [], accepted: true })),
    http.get('*/api/practice/patients', () => HttpResponse.json({
      patients: Object.entries(names).map(([id, name]) => ({ id, name, linkStatus: 'UNLINKED' })),
    })),
    http.get('*/api/practice/patients/:id', ({ params }) => HttpResponse.json({
      id: params.id, name: names[String(params.id)], contact: null, observation: null, sessionFeeCents: null, linkStatus: 'UNLINKED', linkedPatientId: null,
    })),
    http.get('*/api/practice/consultations', () => HttpResponse.json({ consultations: [] })),
    http.get('*/api/practice/finance', () => HttpResponse.json({
      month, entries: [entry],
      summary: { receivedCents: 0, pendingCents: 15000, pendingWithoutAmount: 0, pendingCount: 1, paidCount: 0, waivedCount: 0 },
      openBalance: { count: 1, cents: 15000, withoutAmount: 0, overdueCount: 0 },
    })),
  ));

  it('ficha nova: Cancelar, outra ficha e a mesma ficha perguntam antes de perder o texto', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/consultorio/pacientes/lia');
    await screen.findByRole('heading', { name: 'Lia Fictícia' });
    await user.click(screen.getByRole('button', { name: 'Nova ficha' }));
    const name = screen.getByRole('textbox', { name: 'Nome ou apelido' });
    fireEvent.change(name, { target: { value: 'Noa Fictícia' } });

    const list = screen.getByRole('navigation', { name: 'Fichas ativas' });
    for (const target of [
      screen.getByRole('button', { name: 'Cancelar' }),
      within(list).getByRole('link', { name: /Rui/ }),
      within(list).getByRole('link', { name: /Lia/ }),
    ]) {
      await user.click(target);
      await stay();
      expect(name).toBeInTheDocument();
      expect(name).toHaveValue('Noa Fictícia');
    }

    await user.click(within(list).getByRole('link', { name: /Rui/ }));
    await leave();
    expect(await screen.findByRole('heading', { name: 'Rui Fictício' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/consultorio/pacientes/rui');
  });

  it('editar uma ficha: "Nova ficha" pergunta antes de descartar a edição', async () => {
    const user = userEvent.setup();
    renderRoute('/consultorio/pacientes/lia');
    await user.click(await screen.findByRole('button', { name: 'Editar ficha' }));
    const name = screen.getByRole('textbox', { name: 'Nome ou apelido' });
    fireEvent.change(name, { target: { value: 'Lia Mudada' } });
    await user.click(screen.getByRole('button', { name: 'Nova ficha' }));
    await stay();
    expect(name).toHaveValue('Lia Mudada');

    await user.click(screen.getByRole('button', { name: 'Nova ficha' }));
    await leave();
    expect(await screen.findByRole('heading', { name: 'Nova ficha' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nome ou apelido' })).toHaveValue('');
  });

  it('ficha nova: salvar abre a ficha sem perguntar', async () => {
    server.use(http.post('*/api/practice/patients', () => HttpResponse.json({ id: 'rui' }, { status: 201 })));
    const user = userEvent.setup();
    renderRoute('/consultorio/pacientes');
    await user.click(await screen.findByRole('button', { name: 'Nova ficha' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nome ou apelido' }), { target: { value: 'Rui Fictício' } });
    await user.click(screen.getByRole('button', { name: 'Salvar ficha' }));
    expect(await screen.findByRole('heading', { name: 'Rui Fictício' })).toBeInTheDocument();
    noQuestion();
  });

  it('consulta nova: a hora escolhida conta como mudança', async () => {
    const user = userEvent.setup();
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Nova consulta' }));
    const dialog = screen.getByRole('dialog', { name: 'Nova consulta' });
    fireEvent.change(within(dialog).getByLabelText('Hora de início'), { target: { value: '14:00' } });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await stay();
    expect(within(dialog).getByLabelText('Hora de início')).toHaveValue('14:00');
  });

  it('cobrança: aberta e fechada sem mudança sai direto; com a forma escolhida, pergunta', async () => {
    const user = userEvent.setup();
    renderRoute('/consultorio/financeiro');
    const opener = await screen.findByRole('button', { name: /Registrar pagamento de Lia/ });
    await user.click(opener);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    noQuestion();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(opener);
    await user.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Pix' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    await leave();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
