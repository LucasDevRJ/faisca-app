import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { todayInAppZone } from '../features/activities/week';
import {
  shiftMonth, type PracticeFinance, type PracticeFinanceEntry, type PracticeFinanceYear,
} from '../features/practice/practice-finance-api';
import { DEFAULT_ACCESSIBILITY, type AccessibilitySettings } from '../features/profile/accessibility';
import { renderRoute } from '../test/render';
import { fakeUser, server } from '../test/server';

// Financeiro do Consultório (DEC-177). Só dados fictícios.
const base = '*/api/practice';
const month = todayInAppZone().slice(0, 7);
const fichaId = '00000000-0000-4000-8000-000000000436';
const pending: PracticeFinanceEntry = {
  consultationId: 'consulta-1', startsAt: `${month}-01T17:00:00Z`, endsAt: `${month}-01T17:50:00Z`, practicePatientId: fichaId,
  name: 'Lia Fictícia', status: 'PENDING', amountCents: 15000, paidOn: null, method: null,
};
const paid: PracticeFinanceEntry = {
  ...pending, consultationId: 'consulta-2', name: 'Rui Fictício', status: 'PAID', amountCents: 12000, paidOn: `${month}-01`, method: 'PIX',
};
const finance = (entries: PracticeFinanceEntry[], overdueCount = 0): PracticeFinance => ({
  month, entries,
  summary: { receivedCents: 12000, pendingCents: 15000, pendingWithoutAmount: 0, pendingCount: 1, paidCount: 1, waivedCount: 0 },
  openBalance: { count: 3, cents: 45000, withoutAmount: 0, overdueCount },
});
const asProfessional = (accessibility: Partial<AccessibilitySettings> = {}) => http.get('*/api/auth/me', () => HttpResponse.json({
  user: { ...fakeUser, accessibility: { ...DEFAULT_ACCESSIBILITY, ...accessibility }, profiles: { patient: false, therapist: true }, professionalKind: 'PSICOLOGIA', isPracticeInvited: true },
}));
const saved = () => new HttpResponse(null, { status: 204 });

beforeEach(() => {
  server.use(
    asProfessional(),
    http.get(base + '/privacy', () => HttpResponse.json({ version: '2026-12.12', title: 'Privacidade no Consultório', sections: [], accepted: true })),
  );
});
afterEach(() => vi.restoreAllMocks());

describe('Consultório → Financeiro', () => {
  it('mostra o resumo do mês e registra um pagamento com valor, data e forma', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(
      http.get(base + '/finance', () => HttpResponse.json(finance([pending, paid], 1))),
      http.put(base + '/finance/consultations/consulta-1', async ({ request }) => {
        bodies.push(await request.json());
        return saved();
      }),
    );
    renderRoute('/consultorio/financeiro');
    const summary = await screen.findByText('Recebido no mês');
    expect(summary.parentElement).toHaveTextContent(/R\$\s120,00/);
    expect(screen.getByText(/Somando todos os meses/))
      .toHaveTextContent(/R\$\s450,00 a receber em 3 consultas\. Uma delas está a receber há mais de 30 dias\./);
    expect(screen.getByRole('link', { name: 'Financeiro' })).toHaveAttribute('aria-current', 'page');
    await user.click(screen.getByRole('button', { name: /Registrar pagamento de Lia Fictícia/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Pagamento da consulta' });
    expect(within(dialog).getByRole('radio', { name: /Pago/ })).toBeChecked();
    const amount = within(dialog).getByRole('textbox', { name: 'Valor pago (R$)' });
    expect(amount).toHaveValue('150,00');
    await user.clear(amount);
    await user.type(amount, '10.000,01');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Escolha a forma de pagamento.')).toBeInTheDocument();
    expect(within(dialog).getByText('Informe um valor entre R$ 0,01 e R$ 10.000,00.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
    await user.clear(amount);
    await user.type(amount, '150');
    await user.click(within(dialog).getByRole('radio', { name: 'Pix' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Pagamento registrado.')).toBeInTheDocument();
    expect(bodies).toEqual([{ status: 'PAID', amountCents: 15000, paidOn: todayInAppZone(), method: 'PIX' }]);
    await waitFor(() => expect(screen.getByRole('button', { name: /pagamento de Lia Fictícia/ })).toHaveFocus());
  });

  it('filtra as pagas, marca uma consulta como sem cobrança e devolve o foco ao filtro', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.get(base + '/finance', () => HttpResponse.json(finance(body ? [pending, { ...paid, status: 'WAIVED' }] : [pending, paid]))),
      http.put(base + '/finance/consultations/consulta-2', async ({ request }) => {
        body = await request.json();
        return saved();
      }),
    );
    renderRoute('/consultorio/financeiro');
    await user.click(await screen.findByRole('button', { name: 'Pagas' }));
    const list = screen.getByRole('list', { name: /Consultas de/ });
    expect(within(list).queryByText('Lia Fictícia')).not.toBeInTheDocument();
    expect(within(list).getByText(/Pago em .* · Pix/)).toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: /Alterar pagamento de Rui Fictício/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Pagamento da consulta' });
    await user.click(within(dialog).getByRole('radio', { name: /Sem cobrança/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Consulta marcada sem cobrança.')).toBeInTheDocument();
    expect(body).toEqual({ status: 'WAIVED' });
    // A linha sai do filtro "Pagas": o foco vai para o filtro ativo.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pagas' })).toHaveFocus());
  });

  it('abre filtrado pela ficha, troca de mês e baixa a planilha sem nome de paciente no arquivo', async () => {
    const user = userEvent.setup();
    const requested: string[] = [];
    server.use(http.get(base + '/finance', ({ request }) => {
      const params = new URL(request.url).searchParams;
      requested.push(`${params.get('month')} ${params.get('practicePatientId')}`);
      return HttpResponse.json(finance([pending]));
    }));
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:planilha');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    let fileName = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { fileName = this.download; });
    renderRoute(`/consultorio/financeiro?ficha=${fichaId}`);
    expect(await screen.findByText('Lia Fictícia', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Baixar planilha' }));
    expect(createUrl).toHaveBeenCalledWith(expect.any(Blob));
    expect(revoke).toHaveBeenCalledWith('blob:planilha');
    expect(fileName).toBe(`faisca-financeiro-${month}.csv`);
    await user.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await screen.findByText('Lia Fictícia', { selector: 'strong' });
    expect(requested).toContain(`${month} ${fichaId}`);
    expect(requested).toContain(`${shiftMonth(month, -1)} ${fichaId}`);
  });

  it('mês sem consultas mostra o estado vazio e a planilha fica desligada', async () => {
    server.use(http.get(base + '/finance', () => HttpResponse.json({
      ...finance([]), openBalance: { count: 0, cents: 0, withoutAmount: 0, overdueCount: 0 },
    })));
    renderRoute('/consultorio/financeiro');
    expect(await screen.findByText(/Nenhuma consulta realizada neste mês/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Baixar planilha' })).toBeDisabled();
    expect(screen.queryByText(/Somando todos os meses/)).not.toBeInTheDocument();
  });

  it('com Sem pressão de tempo, o aviso do saldo não conta dias', async () => {
    server.use(
      asProfessional({ noTimePressure: true }),
      http.get(base + '/finance', () => HttpResponse.json(finance([pending], 2))),
    );
    renderRoute('/consultorio/financeiro');
    const notice = await screen.findByText(/Somando todos os meses/);
    expect(notice).toHaveTextContent(/a receber em 3 consultas\.$/);
    expect(notice).not.toHaveTextContent(/30 dias/);
  });

  it('mostra a mensagem da API quando a ficha não é da profissional', async () => {
    server.use(http.get(base + '/finance', () => HttpResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Você não tem acesso a esta ficha.' } }, { status: 403 },
    )));
    renderRoute(`/consultorio/financeiro?ficha=${fichaId}`);
    expect(await screen.findByText('Você não tem acesso a esta ficha.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: /Consultas de/ })).not.toBeInTheDocument();
  });
});

// Resumo do ano (DEC-178): pela data do pagamento, todas as fichas, sem nome de paciente.
const year = Number(month.slice(0, 4));
const yearSummary = (paidCount: number): PracticeFinanceYear => ({
  year: String(year),
  totalCents: paidCount ? 27000 : 0,
  paidCount,
  months: Array.from({ length: 12 }, (_, index) => ({
    month: `${year}-${String(index + 1).padStart(2, '0')}`,
    receivedCents: paidCount && index === 0 ? 27000 : 0,
    paidCount: paidCount && index === 0 ? paidCount : 0,
  })),
  payments: paidCount
    ? [{ consultationId: 'consulta-2', paidOn: `${year}-01-05`, startsAt: `${year}-01-02T17:00:00Z`, name: 'Lia Fictícia', amountCents: 27000, method: 'PIX' }]
    : [],
});

describe('Consultório → Financeiro → Ano', () => {
  it('mostra o total e os 12 meses, anda de ano em ano e baixa a planilha do ano', async () => {
    const user = userEvent.setup();
    const years: string[] = [];
    server.use(
      http.get(base + '/finance', () => HttpResponse.json(finance([pending, paid]))),
      http.get(base + '/finance/year', ({ request }) => {
        const asked = new URL(request.url).searchParams.get('year')!;
        years.push(asked);
        return HttpResponse.json({ ...yearSummary(2), year: asked });
      }),
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:planilha');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    let fileName = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { fileName = this.download; });
    renderRoute('/consultorio/financeiro');

    const view = await screen.findByRole('group', { name: 'Visão' });
    expect(within(view).getByRole('button', { name: 'Mês' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(view).getByRole('button', { name: 'Ano' }));

    const total = await screen.findByText(`Recebido em ${year}`);
    expect(total.parentElement).toHaveTextContent(/R\$\s270,00/);
    expect(total.parentElement).toHaveTextContent('2 pagamentos · somados pela data do pagamento');
    const months = screen.getByRole('list', { name: `Recebido por mês em ${year}` });
    expect(within(months).getAllByRole('listitem')).toHaveLength(12);
    expect(within(months).getAllByRole('listitem')[0]).toHaveTextContent(/janeiro.*R\$\s270,00, 2 pagamentos/);
    expect(screen.getByText(/pela data do pagamento\. Na visão Mês/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Próximo ano' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Baixar planilha do ano' }));
    expect(fileName).toBe(`faisca-financeiro-${year}.csv`);
    await user.click(screen.getByRole('button', { name: 'Ano anterior' }));
    expect(await screen.findByText(`Recebido em ${year - 1}`)).toBeInTheDocument();
    expect(years).toEqual(expect.arrayContaining([String(year), String(year - 1)]));

    await user.click(within(view).getByRole('button', { name: 'Mês' }));
    expect(await screen.findByText('Recebido no mês')).toBeInTheDocument();
  });

  it('ano sem pagamentos mostra o estado vazio e a planilha fica desligada', async () => {
    server.use(http.get(base + '/finance/year', () => HttpResponse.json(yearSummary(0))));
    renderRoute('/consultorio/financeiro?visao=ano');
    expect(await screen.findByText(`Nenhum pagamento registrado em ${year}.`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Baixar planilha do ano' })).toBeDisabled();
    expect(screen.queryByRole('list', { name: `Recebido por mês em ${year}` })).not.toBeInTheDocument();
  });

  it('com uma ficha escolhida, só o mês: sem a escolha de visão', async () => {
    const requested: string[] = [];
    server.use(
      http.get(base + '/finance', () => HttpResponse.json(finance([pending]))),
      http.get(base + '/finance/year', ({ request }) => { requested.push(request.url); return HttpResponse.json(yearSummary(1)); }),
    );
    renderRoute(`/consultorio/financeiro?ficha=${fichaId}&visao=ano`);
    expect(await screen.findByText('Lia Fictícia', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Visão' })).not.toBeInTheDocument();
    expect(requested).toEqual([]);
  });

  it('não volta antes de 2020, o primeiro ano aceito pela API', async () => {
    const user = userEvent.setup();
    server.use(http.get(base + '/finance/year', ({ request }) =>
      HttpResponse.json({ ...yearSummary(0), year: new URL(request.url).searchParams.get('year')! })));
    renderRoute('/consultorio/financeiro?visao=ano');
    await screen.findByText(`Recebido em ${year}`);
    for (let shown = year; shown > 2020; shown -= 1) {
      await user.click(screen.getByRole('button', { name: 'Ano anterior' }));
      await screen.findByText(`Recebido em ${shown - 1}`);
    }
    expect(screen.getByRole('button', { name: 'Ano anterior' })).toBeDisabled();
  });

  it('erro da API aparece sem quebrar a tela', async () => {
    server.use(http.get(base + '/finance/year', () => HttpResponse.json(
      { error: { code: 'PRACTICE_INVALID_YEAR', message: 'Escolha um ano até o atual.' } }, { status: 400 },
    )));
    renderRoute('/consultorio/financeiro?visao=ano');
    expect(await screen.findByText('Escolha um ano até o atual.')).toBeInTheDocument();
  });
});
