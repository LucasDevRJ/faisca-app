import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { todayInAppZone } from '../features/activities/week';
import { shiftMonth, type PracticeFinance, type PracticeFinanceEntry } from '../features/practice/practice-finance-api';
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
