import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotesSummary, PracticeNote } from '../features/practice/practice-notes-api';
import * as pdfDownload from '../lib/pdf-download';
import { renderRoute } from '../test/render';
import { fakeUser, server } from '../test/server';

// PDF dos registros de sessão, ficha arquivada e quem perdeu o convite (DEC-201, DEC-204). Só dados fictícios.
const base = '*/api/practice';
const id = '00000000-0000-4000-8000-000000000435';
const path = `/consultorio/pacientes/${id}`;
const password = 'senha-ficticia-435';
const error = (status: number, code: string, message: string) => HttpResponse.json({ error: { code, message } }, { status });
const noContent = () => new HttpResponse(null, { status: 204 });

const note = (changes: Partial<PracticeNote> = {}): PracticeNote => ({
  id: 'registro-1', version: 2, revision: 1, status: 'FINAL', kind: 'EVOLUCAO', occurredOn: '2026-10-08', consultation: null,
  text: 'Texto fictício finalizado.', finalizedAt: '2026-10-09T15:00:00Z', voidedAt: null, ...changes,
});

let api: {
  invited: boolean; notePatients: number; archivedAt: string | null; writes: boolean; unlocked: boolean; notes: PracticeNote[];
  summary: NotesSummary | null; periods: string[]; pdfs: unknown[]; pdfAnswer: () => Response; calls: string[];
  profile: { fullName: string | null; councilNumber: string | null };
};

beforeEach(() => {
  api = {
    invited: true, notePatients: 1, archivedAt: null, writes: true, unlocked: true, notes: [note()],
    summary: { finalized: 8, reserved: 2, drafts: 1, voided: 1 }, periods: [], pdfs: [],
    pdfAnswer: () => new HttpResponse('%PDF-1.7', { headers: { 'Content-Type': 'application/pdf' } }), calls: [],
    profile: { fullName: 'Bianca Fictícia', councilNumber: 'CRP 00/00000' },
  };
  const access = () => HttpResponse.json({ unlocked: api.unlocked, expiresInSeconds: api.unlocked ? 1800 : 0 });
  const refused = () => error(403, 'FORBIDDEN', 'Você não tem acesso ao Consultório.');
  // As rotas do Consultório, menos as de ler registros, exigem o convite.
  const invited = (name: string, answer: (request: Request) => Response) => ({ request }: { request: Request }) => {
    api.calls.push(name);
    return api.invited ? answer(request) : refused();
  };
  const item = () => ({ id, name: 'Ana Fictícia', linkStatus: 'UNLINKED', archivedAt: api.archivedAt });
  server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({
      user: {
        ...fakeUser, name: 'Bia', profiles: { patient: false, therapist: true }, professionalKind: 'PSICOLOGIA',
        isPracticeInvited: api.invited, practiceNotePatients: api.notePatients,
      },
    })),
    http.get('*/api/profile', () => HttpResponse.json({
      profile: {
        fullName: api.profile.fullName, palette: 'SALVIA', avatarVersion: null,
        professional: { kind: 'PSICOLOGIA', councilNumber: api.profile.councilNumber },
      },
    })),
    http.get(base + '/privacy', invited('GET aviso', () =>
      HttpResponse.json({ version: '2026-12.21', title: 'Privacidade no Consultório', sections: [], accepted: true }))),
    http.get(base + '/patients', invited('GET fichas', (request) => {
      const archived = new URL(request.url).searchParams.get('archived') === 'true';
      return HttpResponse.json({ patients: archived === !!api.archivedAt ? [item()] : [] });
    })),
    http.get(`${base}/patients/${id}`, invited('GET ficha', () => HttpResponse.json({
      ...item(), contact: null, observation: null, sessionFeeCents: null, linkedPatientId: null,
      sessionNotes: api.writes && !api.archivedAt,
      sessionNotesReadOnly: (!api.writes || !!api.archivedAt) && api.notes.length > 0,
    }))),
    http.put(`${base}/patients/${id}/archive`, invited('PUT arquivar', () => { api.archivedAt = '2026-11-15T15:00:00Z'; return noContent(); })),
    http.delete(`${base}/patients/${id}/archive`, invited('DELETE arquivar', () => { api.archivedAt = null; return noContent(); })),
    http.get(base + '/finance', invited('GET financeiro', () => HttpResponse.json({
      month: '2026-12', entries: [],
      summary: { receivedCents: 0, pendingCents: 0, pendingWithoutAmount: 0, pendingCount: 0, paidCount: 0, waivedCount: 0 },
      openBalance: { count: 0, cents: 0, withoutAmount: 0, overdueCount: 0 },
    }))),
    http.get(base + '/notes-access', access),
    http.put(base + '/notes-access', access),
    http.delete(base + '/notes-access', () => { api.unlocked = false; return noContent(); }),
    http.post(base + '/notes-access', () => { api.unlocked = true; return access(); }),
    http.get(base + '/notes/patients', () => {
      api.calls.push('GET fichas com registros');
      return HttpResponse.json({ patients: [
        { id, name: 'Ana Fictícia', archivedAt: null, notes: 12 },
        { id: 'outra', name: 'Davi Exemplo', archivedAt: '2026-11-15T15:00:00Z', notes: 1 },
      ] });
    }),
    http.get(`${base}/patients/${id}/notes`, () => HttpResponse.json({ notes: api.notes, next: null })),
    http.get(`${base}/patients/${id}/notes/summary`, ({ request }) => {
      api.periods.push(new URL(request.url).search);
      return api.summary ? HttpResponse.json(api.summary) : error(500, 'INTERNAL_ERROR', 'Algo deu errado.');
    }),
    http.post(`${base}/patients/${id}/notes/pdf`, async ({ request }) => {
      api.pdfs.push(await request.json());
      return api.pdfAnswer();
    }),
  );
});
afterEach(() => { vi.restoreAllMocks(); });

async function openPdf(name: 'Baixar tudo em PDF' | 'Cópia para o paciente') {
  const user = userEvent.setup();
  const view = renderRoute(path);
  await user.click(await screen.findByRole('button', { name }, { timeout: 8_000 }));
  const dialog = await screen.findByRole('dialog', { name });
  return { user, dialog, area: within(dialog), ...view };
}
const inMemory = ({ queryClient }: Pick<ReturnType<typeof renderRoute>, 'queryClient'>) => JSON.stringify([
  queryClient.getQueryCache().getAll().map(({ state }) => [state.data, state.error]),
  queryClient.getMutationCache().getAll().map(({ state }) => [state.variables, state.error]),
]);

describe('a janela do PDF', () => {
  it('baixa a cópia para o paciente com a senha, sem guardar a senha, e volta à ficha', async () => {
    const save = vi.spyOn(pdfDownload, 'savePdf').mockImplementation(() => {});
    const { user, dialog, area, queryClient } = await openPdf('Cópia para o paciente');
    expect(dialog).toHaveTextContent('Ana Fictícia');
    expect(await area.findByText(/^8 registros finalizados, do mais antigo ao mais novo/)).toBeInTheDocument();
    expect(area.getByText(/^2 reservados, 1 rascunho e 1 anulado\. O PDF diz/)).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent('não está no perfil');
    await user.type(area.getByLabelText('Sua senha'), password);
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    expect(await screen.findByText('PDF disponível nos downloads.')).toBeInTheDocument();
    expect(api.pdfs).toEqual([{ type: 'PATIENT_COPY', password }]);
    expect(save).toHaveBeenCalledOnce();
    // Sem o nome do paciente: ele ficaria no histórico de downloads.
    expect(save.mock.calls[0]![1]).toMatch(/^faisca-copia-paciente-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cópia para o paciente' })).toHaveFocus());
    expect(inMemory({ queryClient })).not.toContain(password);
  });

  it('no completo, diz tudo o que vai e orienta a não entregar', async () => {
    const save = vi.spyOn(pdfDownload, 'savePdf').mockImplementation(() => {});
    const { user, area } = await openPdf('Baixar tudo em PDF');
    expect(area.getByText('Este é para você guardar. Para entregar, use a Cópia para o paciente.')).toBeInTheDocument();
    expect((await area.findAllByRole('listitem')).map((item) => item.textContent)).toEqual([
      '8 finalizados, com as versões anteriores', '2 reservados, marcados', '1 rascunho, marcado como não finalizado', '1 anulado, com a data',
    ]);
    await user.type(area.getByLabelText('Sua senha'), password);
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(api.pdfs).toEqual([{ type: 'COMPLETE', password }]);
  });

  it('antes de baixar, o erro da primeira data continua na tela enquanto ela preenche a segunda', async () => {
    const { user, area } = await openPdf('Baixar tudo em PDF');
    await user.click(area.getByRole('radio', { name: 'Escolher datas' }));
    await user.type(area.getByLabelText('De'), '1926-12-10');
    // Ainda digitando: o ano pode estar incompleto.
    expect(area.queryByText('Confira o ano da data.')).not.toBeInTheDocument();
    await user.click(area.getByLabelText('Até'));
    expect(area.getByLabelText('De')).toHaveAccessibleDescription(/Confira o ano da data\./);
    await user.click(area.getByLabelText('De'));
    expect(area.queryByText('Confira o ano da data.')).not.toBeInTheDocument();
  });

  it('com datas, confere a ordem, conta o período escolhido e manda só ele', async () => {
    vi.spyOn(pdfDownload, 'savePdf').mockImplementation(() => {});
    const { user, area } = await openPdf('Baixar tudo em PDF');
    await user.click(area.getByRole('radio', { name: 'Escolher datas' }));
    await user.type(area.getByLabelText('Sua senha'), password);
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    expect(area.getByText('Escolha ao menos uma data.')).toBeInTheDocument();
    await waitFor(() => expect(area.getByLabelText('De')).toHaveFocus());
    await user.type(area.getByLabelText('De'), '1926-12-10');
    await user.tab();
    expect(area.getByLabelText('De')).toHaveAccessibleDescription(/Confira o ano da data\./);
    await user.clear(area.getByLabelText('De'));
    await user.type(area.getByLabelText('De'), '2026-12-10');
    await user.type(area.getByLabelText('Até'), '2026-12-01');
    expect(area.getByLabelText('Até')).toHaveAccessibleDescription(/A data final deve ser igual ou posterior à inicial\./);
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    expect(api.pdfs).toEqual([]);
    await user.clear(area.getByLabelText('Até'));
    await user.type(area.getByLabelText('Até'), '2026-12-31');
    await waitFor(() => expect(api.periods).toContain('?from=2026-12-10&to=2026-12-31'));
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    await waitFor(() => expect(api.pdfs).toEqual([{ type: 'COMPLETE', password, from: '2026-12-10', to: '2026-12-31' }]));
  });

  it('sem nada para a cópia, explica e não deixa baixar um PDF vazio', async () => {
    api.summary = { finalized: 0, reserved: 1, drafts: 1, voided: 0 };
    const { area } = await openPdf('Cópia para o paciente');
    expect(await area.findByText('Nenhum registro desta ficha entra na cópia.')).toBeInTheDocument();
    expect(area.getByText('1 reservado e 1 rascunho.')).toBeInTheDocument();
    expect(area.getByRole('button', { name: 'Baixar PDF' })).toBeDisabled();
  });

  it('sem a contagem, deixa baixar e tentar contar de novo', async () => {
    api.summary = null;
    const { user, area } = await openPdf('Baixar tudo em PDF');
    expect(await area.findByText(/Não deu para contar os registros agora/)).toBeInTheDocument();
    expect(area.getByRole('button', { name: 'Baixar PDF' })).toBeEnabled();
    api.summary = { finalized: 1, reserved: 0, drafts: 0, voided: 0 };
    await user.click(area.getByRole('button', { name: 'Contar de novo' }));
    expect(await area.findByText('1 finalizado, com as versões anteriores')).toBeInTheDocument();
  });

  it('mostra a senha errada no campo e os outros erros da API, e tira a senha da tela', async () => {
    const { user, area } = await openPdf('Baixar tudo em PDF');
    const field = area.getByLabelText('Sua senha');
    const download = area.getByRole('button', { name: 'Baixar PDF' });
    await user.click(download);
    expect(field).toHaveAccessibleDescription(/Digite a sua senha\./);
    expect(api.pdfs).toEqual([]);
    api.pdfAnswer = () => error(400, 'INVALID_PASSWORD', 'A senha não confere.');
    await user.type(field, 'outra-senha');
    await user.click(download);
    await waitFor(() => expect(field).toHaveAccessibleDescription(/A senha não confere\./));
    expect(field).toHaveValue('');
    expect(field).toHaveFocus();
    api.pdfAnswer = () => error(413, 'PRACTICE_PDF_TOO_LARGE', 'O PDF ficou grande demais. Escolha um período menor.');
    await user.type(field, password);
    await user.click(download);
    const tooLarge = await area.findByText('O PDF ficou grande demais. Escolha um período menor.');
    // O que ela precisa mudar é o período: o foco vai para o aviso, sem abrir o teclado na senha.
    expect(tooLarge.parentElement).toHaveFocus();
    expect(field).toHaveValue('');
  });

  it('enquanto gera, avisa e não deixa pedir outro; se os registros fecharem, pede a senha de novo', async () => {
    let answer = () => {};
    const waiting = new Promise<void>((resolve) => { answer = resolve; });
    server.use(http.post(`${base}/patients/${id}/notes/pdf`, async () => {
      await waiting;
      api.unlocked = false;
      return error(403, 'PRACTICE_NOTES_LOCKED', 'Digite a senha da sua conta para abrir os registros de sessão.');
    }));
    const { user, area } = await openPdf('Baixar tudo em PDF');
    await user.type(area.getByLabelText('Sua senha'), password);
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    expect(await area.findByText('Preparando o arquivo. Pode levar alguns segundos.')).toBeInTheDocument();
    expect(area.getByRole('button', { name: 'Gerando o PDF…' })).toBeDisabled();
    answer();
    expect(await screen.findByRole('button', { name: 'Abrir registros' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Texto fictício finalizado.')).not.toBeInTheDocument();
  });

  it.each([
    ['o 10º erro seguido', 400, 'INVALID_PASSWORD', 'A senha não confere.'],
    ['o 20º erro seguido', 429, 'PASSWORD_LOCKED', 'Foram muitas senhas erradas neste aparelho.'],
  ])('se %s da senha fechar os registros na API, a tela os fecha na hora e continua dizendo o motivo (DEC-209)', async (_when, status, code, message) => {
    api.pdfAnswer = () => { api.unlocked = false; return error(status, code, message); };
    const { user, area } = await openPdf('Baixar tudo em PDF');
    await user.type(area.getByLabelText('Sua senha'), 'outra-senha');
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    expect(await screen.findByText('Os registros fecharam.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Texto fictício finalizado.')).not.toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    const field = screen.getByLabelText('Sua senha');
    (code === 'INVALID_PASSWORD' ? expect(field) : expect(field).not).toBeInvalid();

    // Depois de abrir de novo, o motivo antigo não volta quando ela tranca.
    await user.type(field, password);
    await user.click(screen.getByRole('button', { name: 'Abrir registros' }));
    await user.click(await screen.findByRole('button', { name: 'Trancar' }));
    expect(await screen.findByText('Registros trancados.')).toBeInTheDocument();
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('enquanto os registros continuam abertos, a senha errada não deixa motivo para depois', async () => {
    api.pdfAnswer = () => error(400, 'INVALID_PASSWORD', 'A senha não confere.');
    const { user, area } = await openPdf('Baixar tudo em PDF');
    await user.type(area.getByLabelText('Sua senha'), 'outra-senha');
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    expect(await area.findByText('A senha não confere.')).toBeInTheDocument();
    await user.click(area.getByRole('button', { name: 'Cancelar' }));
    await user.click(screen.getByRole('button', { name: 'Trancar' }));
    expect(await screen.findByText('Registros trancados.')).toBeInTheDocument();
    expect(screen.queryByText('A senha não confere.')).not.toBeInTheDocument();
  });

  it.each(['Cancelar', 'Trancar em outra janela'])('%s no meio descarta o PDF que ainda chegar', async (way) => {
    const save = vi.spyOn(pdfDownload, 'savePdf').mockImplementation(() => {});
    let answer = () => {};
    let answered = false;
    const waiting = new Promise<void>((resolve) => { answer = resolve; });
    server.use(http.post(`${base}/patients/${id}/notes/pdf`, async () => {
      await waiting;
      answered = true;
      return api.pdfAnswer();
    }));
    const { user, area, queryClient } = await openPdf('Baixar tudo em PDF');
    await user.type(area.getByLabelText('Sua senha'), password);
    await user.click(area.getByRole('button', { name: 'Baixar PDF' }));
    await area.findByRole('button', { name: 'Gerando o PDF…' });
    if (way === 'Cancelar') await user.click(area.getByRole('button', { name: 'Cancelar' }));
    else {
      api.unlocked = false;
      await act(() => queryClient.refetchQueries({ queryKey: ['practice-notes', fakeUser.id, 'access'] }));
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    answer();
    await waitFor(() => expect(answered).toBe(true));
    await act(() => new Promise((resolve) => { setTimeout(resolve, 50); }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.queryByText('PDF disponível nos downloads.')).not.toBeInTheDocument();
  });

  it.each([
    [null, null, 'Seu nome completo e seu CRP não estão no perfil. O PDF vai sair com o nome “Bia” e sem CRP.', '/conta#profile-title'],
    [null, 'CRP 00/00000', 'Seu nome completo não está no perfil. O PDF vai sair com o nome “Bia”.', '/conta#profile-title'],
    ['Bianca Fictícia', null, 'Seu CRP não está no perfil. O PDF vai sair sem ele.', '/conta#professional-title'],
  ])('com nome completo %s e CRP %s, avisa o que falta sem impedir', async (fullName, councilNumber, text, href) => {
    api.profile = { fullName, councilNumber };
    const { area } = await openPdf('Cópia para o paciente');
    expect(await area.findByText(text)).toBeInTheDocument();
    expect(area.getByRole('link', { name: 'Completar em Conta' })).toHaveAttribute('href', href);
    expect(area.getByRole('button', { name: 'Baixar PDF' })).toBeEnabled();
  });

  it('não aparece na ficha sem registros', async () => {
    api.notes = [];
    renderRoute(path);
    expect(await screen.findByText('Nenhum registro nesta ficha.', undefined, { timeout: 8_000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Baixar tudo em PDF' })).not.toBeInTheDocument();
  });
});

describe('a ficha arquivada', () => {
  it('abre pelo filtro só para leitura e volta às ativas quando é reativada', async () => {
    api.archivedAt = '2026-11-15T15:00:00Z';
    const user = userEvent.setup();
    const { router } = renderRoute('/consultorio/pacientes');
    expect(await screen.findByText('Nenhuma ficha ativa.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Arquivadas' }));
    await user.click(await within(screen.getByRole('navigation', { name: 'Fichas arquivadas' })).findByRole('link', { name: /Ana Fictícia/ }));
    expect(await screen.findByText('Arquivada em 15/11/2026')).toBeInTheDocument();
    expect(screen.getByText('Ficha arquivada: dá para ler e baixar. Para escrever de novo, reative a ficha.')).toBeInTheDocument();
    expect(await screen.findByText('Texto fictício finalizado.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver versões anteriores' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Baixar tudo em PDF' })).toBeInTheDocument();
    for (const name of ['Novo registro', 'Corrigir', 'Anular', 'Editar ficha', 'Vincular paciente', 'Arquivar ficha']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    server.use(http.delete(`${base}/patients/${id}/archive`, () => error(500, 'INTERNAL_ERROR', 'Algo deu errado.'), { once: true }));
    await user.click(screen.getByRole('button', { name: 'Reativar ficha' }));
    expect(await screen.findByText('Algo deu errado.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reativar ficha' }));
    expect(await screen.findByText('Ficha reativada.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Novo registro' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ana Fictícia' })).toHaveFocus();
    expect(await within(screen.getByRole('navigation', { name: 'Fichas ativas' })).findByRole('link', { name: /Ana Fictícia/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(path);
    // Pagamentos usa a mesma busca que a janela de escrever, e recarregar não pode deixá-la sem resposta.
    expect(await screen.findByText('Nada a receber desta ficha.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('na ficha só para leitura, recarregar o Consultório não quebra os Pagamentos', async () => {
    api.writes = false;
    const { queryClient } = renderRoute(path);
    expect(await screen.findByText('Texto fictício finalizado.')).toBeInTheDocument();
    await queryClient.invalidateQueries({ queryKey: ['practice', fakeUser.id] });
    expect(screen.getByText('Nada a receber desta ficha.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('avisa quando as arquivadas não carregam e tenta de novo', async () => {
    api.archivedAt = '2026-11-15T15:00:00Z';
    const user = userEvent.setup();
    renderRoute('/consultorio/pacientes');
    await screen.findByText('Nenhuma ficha ativa.');
    server.use(http.get(base + '/patients', () => error(500, 'INTERNAL_ERROR', 'Algo deu errado.'), { once: true }));
    await user.click(screen.getByRole('button', { name: 'Arquivadas' }));
    expect(await screen.findByText('Algo deu errado.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('link', { name: /Ana Fictícia/ })).toBeInTheDocument();
  });

  it('sem registros, só avisa que é para leitura; sem nenhuma arquivada, a lista diz', async () => {
    api.notes = [];
    api.archivedAt = '2026-11-15T15:00:00Z';
    const view = renderRoute(path);
    expect(await screen.findByText('Ficha arquivada: só para leitura. Para mudar os dados, reative a ficha.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Registros da sessão' })).not.toBeInTheDocument();
    view.unmount();
    api.archivedAt = null;
    const user = userEvent.setup();
    renderRoute('/consultorio/pacientes');
    await user.click(await screen.findByRole('button', { name: 'Arquivadas' }));
    expect(await screen.findByText('Nenhuma ficha arquivada.')).toBeInTheDocument();
  });

  it('ao arquivar, diz onde os registros continuam', async () => {
    const user = userEvent.setup();
    renderRoute(path);
    await user.click(await screen.findByRole('button', { name: 'Arquivar ficha' }));
    expect(screen.getByRole('dialog', { name: 'Arquivar ficha' }))
      .toHaveTextContent('Para ler, baixar ou reativar a ficha, use o filtro Arquivadas.');
  });
});

describe('sem poder escrever', () => {
  it('com a área fechada e o convite valendo, lê e baixa, mas não escreve', async () => {
    api.writes = false;
    renderRoute(path);
    expect(await screen.findByText('A escrita de registros está fechada para a sua conta. Você ainda pode ler e baixar os que escreveu.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Cópia para o paciente' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo registro' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Corrigir' })).not.toBeInTheDocument();
  });

  it('sem o convite, só mostra as fichas com registros, depois da senha, e não chama o resto do Consultório', async () => {
    api.invited = false;
    api.unlocked = false;
    const user = userEvent.setup();
    renderRoute('/consultorio/pacientes');
    expect(await screen.findByText(/^O Consultório está fechado para a sua conta\./)).toBeInTheDocument();
    const field = await screen.findByLabelText('Sua senha');
    expect(screen.queryByText('Ana Fictícia')).not.toBeInTheDocument();
    expect(api.calls).toEqual([]);
    await user.type(field, password);
    await user.click(screen.getByRole('button', { name: 'Abrir registros' }));
    expect(await screen.findByRole('link', { name: /Davi Exemplo\s*1 registro · Arquivada/ })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /Ana Fictícia\s*12 registros/ }));
    expect(await screen.findByText('Texto fictício finalizado.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Baixar tudo em PDF' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Corrigir' })).not.toBeInTheDocument();
    expect(new Set(api.calls)).toEqual(new Set(['GET fichas com registros']));
    await user.click(screen.getByRole('button', { name: 'Trancar' }));
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument();
    expect(screen.queryByText('Ana Fictícia')).not.toBeInTheDocument();
  });

  it.each([['a lista não carrega', '/consultorio/pacientes', true], ['a ficha não tem registros', '/consultorio/pacientes/sem-registros', false]])(
    'sem o convite, dá para trancar mesmo quando %s', async (_case, route, fails) => {
      api.invited = false;
      if (fails) server.use(http.get(base + '/notes/patients', () => error(500, 'INTERNAL_ERROR', 'Algo deu errado.')));
      const user = userEvent.setup();
      renderRoute(route);
      expect(await screen.findByText(fails ? 'Algo deu errado.' : 'Não há registros de sessão para mostrar nesta ficha.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Trancar' }));
      expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument();
    });

  it('se o convite acaba e a conta não pode ser conferida, o app continua aberto', async () => {
    const { queryClient } = renderRoute(path);
    expect(await screen.findByRole('button', { name: 'Novo registro' })).toBeInTheDocument();
    api.invited = false;
    let checked = false;
    server.use(http.get('*/api/auth/me', () => { checked = true; return error(500, 'INTERNAL_ERROR', 'Algo deu errado.'); }));
    await act(() => queryClient.refetchQueries({ queryKey: ['practice', fakeUser.id, 'notice'] }));
    await waitFor(() => expect(checked).toBe(true));
    expect(await screen.findByText('Você não tem acesso ao Consultório.')).toBeInTheDocument();
    expect(screen.queryByText('Não conseguimos abrir o Faísca agora')).not.toBeInTheDocument();
  });

  it('se o convite acaba com a ficha aberta, passa para a leitura dos registros', async () => {
    const { queryClient } = renderRoute(path);
    expect(await screen.findByRole('button', { name: 'Novo registro' })).toBeInTheDocument();
    api.invited = false;
    await act(() => queryClient.refetchQueries({ queryKey: ['practice', fakeUser.id, 'notice'] }));
    expect(await screen.findByText(/^O Consultório está fechado para a sua conta\./)).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Consultório' })).not.toBeInTheDocument();
  });

  it('quem nunca escreveu continua vendo só a recusa', async () => {
    api.invited = false;
    api.notePatients = 0;
    renderRoute('/consultorio/pacientes');
    expect(await screen.findByText('Você não tem acesso ao Consultório.')).toBeInTheDocument();
  });

  it('pede a verificação em duas etapas quando ela foi desligada', async () => {
    api.invited = false;
    server.use(http.get(base + '/notes-access', () =>
      error(403, 'PRACTICE_TWO_FACTOR_REQUIRED', 'Ative a verificação em duas etapas em Conta para usar o Consultório.')));
    renderRoute('/consultorio/pacientes');
    expect(await screen.findByRole('link', { name: 'Abrir segurança da conta' })).toHaveAttribute('href', '/conta#two-factor-title');
  });

  it.each([[true, 1, 'Consultório · Pacientes'], [false, 1, 'Consultório · Registros de sessão'], [false, 0, null]])(
    'em Meus pacientes, com convite %s e %s ficha com registros, o atalho é %s', async (invited, notePatients, label) => {
      api.invited = invited;
      api.notePatients = notePatients;
      renderRoute('/pacientes');
      await screen.findByRole('heading', { name: 'Meus pacientes' });
      await waitFor(() => expect(screen.queryAllByRole('link', { name: /^Consultório ·/ }).map((link) => link.textContent)).toEqual(label ? [label] : []));
    });
});

describe('excluir a conta com registros guardados', () => {
  async function openDeletion() {
    const sent: unknown[] = [];
    server.use(http.post('*/api/auth/delete-account', async ({ request }) => {
      const body = await request.json() as { practiceNotesKept?: boolean };
      sent.push(body);
      if (body.practiceNotesKept) return error(400, 'INVALID_PASSWORD', 'A senha não confere.');
      api.notePatients = 1;
      return error(409, 'PRACTICE_NOTES_NOT_CONFIRMED', 'Confirme que guardou os registros.');
    }));
    const user = userEvent.setup();
    const { queryClient } = renderRoute('/conta');
    await user.click(await screen.findByRole('button', { name: 'Excluir minha conta' }));
    return { user, sent, queryClient, dialog: within(screen.getByRole('dialog', { name: 'Excluir sua conta?' })) };
  }

  it('só envia depois de ela marcar que guardou os registros', async () => {
    api.notePatients = 2;
    const { user, sent, dialog } = await openDeletion();
    expect(dialog.getByText('as fichas, a agenda, o financeiro e os registros do seu Consultório;')).toBeInTheDocument();
    expect(dialog.getByRole('heading', { name: 'Você tem registros de sessão em 2 fichas' })).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: 'Abrir o Consultório' })).toHaveAttribute('href', '/consultorio/pacientes');
    await user.type(dialog.getByLabelText('Sua senha'), password);
    await user.click(dialog.getByRole('button', { name: 'Excluir minha conta' }));
    const kept = dialog.getByRole('checkbox', { name: 'Já guardei os registros que preciso manter' });
    expect(kept).toHaveAccessibleDescription('Marque a caixa para confirmar que já guardou os registros.');
    await waitFor(() => expect(kept).toHaveFocus());
    expect(sent).toEqual([]);
    await user.click(kept);
    await user.click(dialog.getByRole('button', { name: 'Excluir minha conta' }));
    await waitFor(() => expect(sent).toEqual([{ password, practiceNotesKept: true }]));
  });

  it('se o primeiro registro é mais novo que a tela, a recusa da API traz a confirmação', async () => {
    api.notePatients = 0;
    const { user, sent, dialog, queryClient } = await openDeletion();
    expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();
    await user.type(dialog.getByLabelText('Sua senha'), password);
    await user.click(dialog.getByRole('button', { name: 'Excluir minha conta' }));
    expect(await dialog.findByRole('checkbox', { name: 'Já guardei os registros que preciso manter' })).toBeInTheDocument();
    expect(dialog.getByRole('heading', { name: 'Você tem registros de sessão em 1 ficha' })).toBeInTheDocument();
    expect(sent).toEqual([{ password }]);
    // A API recusou antes de conferir a senha, que costuma ser a certa: fechou a janela, saiu da memória.
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(inMemory({ queryClient })).not.toContain(password));
  });
});
