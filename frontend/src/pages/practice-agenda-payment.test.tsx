import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayInAppZone } from '../features/activities/week';
import type { PracticeConsultation } from '../features/practice/practice-agenda-api';
import type { PracticeFinance, PracticeFinanceEntry } from '../features/practice/practice-finance-api';
import { renderRoute } from '../test/render';
import { fakeUser, server } from '../test/server';

// Pagamento pelo detalhe da consulta na Agenda (#495, DEC-177). Só dados fictícios.
const base = '*/api/practice';
const yesterday = addDays(todayInAppZone(), -1);
const tomorrow = addDays(todayInAppZone(), 1);
const consultation = (day: string): PracticeConsultation => ({
  id: 'consulta-1', revision: 0, startsAt: `${day}T17:00:00Z`, endsAt: `${day}T17:50:00Z`,
  frequency: null, name: 'Lia Fictícia', status: 'ACCEPTED',
});
const entry = (changes: Partial<PracticeFinanceEntry> = {}): PracticeFinanceEntry => ({
  consultationId: 'consulta-1', startsAt: `${yesterday}T17:00:00Z`, endsAt: `${yesterday}T17:50:00Z`,
  practicePatientId: '00000000-0000-4000-8000-000000000495', name: 'Lia Fictícia',
  status: 'PENDING', amountCents: 15000, paidOn: null, method: null, ...changes,
});
const finance = (entries: PracticeFinanceEntry[]): PracticeFinance => ({
  month: yesterday.slice(0, 7), entries,
  summary: { receivedCents: 0, pendingCents: 15000, pendingWithoutAmount: 0, pendingCount: 1, paidCount: 0, waivedCount: 0 },
  openBalance: { count: 1, cents: 15000, withoutAmount: 0, overdueCount: 0 },
});

beforeEach(() => {
  server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({
      user: { ...fakeUser, profiles: { patient: false, therapist: true }, professionalKind: 'PSICOLOGIA', isPracticeInvited: true },
    })),
    http.get(base + '/privacy', () => HttpResponse.json({ version: '2026-12.12', title: 'Privacidade no Consultório', sections: [], accepted: true })),
  );
});

describe('Agenda do Consultório → pagamento da consulta', () => {
  it('mostra a consulta que já aconteceu como a receber e registra o pagamento pela Agenda', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    const months: (string | null)[] = [];
    server.use(
      http.get(base + '/consultations', () => HttpResponse.json({ consultations: [consultation(yesterday)] })),
      http.get(base + '/finance', ({ request }) => {
        months.push(new URL(request.url).searchParams.get('month'));
        return HttpResponse.json(finance([bodies.length
          ? entry({ status: 'PAID', paidOn: todayInAppZone(), method: 'PIX' }) : entry()]));
      }),
      http.put(base + '/finance/consultations/consulta-1', async ({ request }) => {
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Período anterior' }));
    await user.click(await screen.findByRole('button', { name: /Lia Fictícia/ }));
    let dialog = await screen.findByRole('dialog', { name: 'Lia Fictícia' });
    const payment = await within(dialog).findByRole('region', { name: 'Pagamento' });
    expect(await within(payment).findByText(/A receber · R\$\s150,00/)).toBeInTheDocument();
    expect(new Set(months)).toEqual(new Set([yesterday.slice(0, 7)]));
    expect(within(dialog).queryByRole('button', { name: 'Remarcar' })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Registrar pagamento' }));
    const charge = await screen.findByRole('dialog', { name: 'Pagamento da consulta' });
    await user.click(within(charge).getByRole('radio', { name: 'Pix' }));
    await user.click(within(charge).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Pagamento registrado.')).toBeInTheDocument();
    expect(bodies).toEqual([{ status: 'PAID', amountCents: 15000, paidOn: todayInAppZone(), method: 'PIX' }]);
    const slot = screen.getByRole('button', { name: /Lia Fictícia/ });
    await waitFor(() => expect(slot).toHaveFocus());

    await user.click(slot);
    dialog = await screen.findByRole('dialog', { name: 'Lia Fictícia' });
    expect(await within(dialog).findByText(/Pago · R\$\s150,00 em \d{2}\/\d{2} · Pix/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Alterar pagamento' })).toBeInTheDocument();
  });

  it('cancelar a janela de pagamento volta ao detalhe; sem cobrança aparece sem valor', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(base + '/consultations', () => HttpResponse.json({ consultations: [consultation(yesterday)] })),
      http.get(base + '/finance', () => HttpResponse.json(finance([entry({ status: 'WAIVED', amountCents: null })]))),
    );
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Período anterior' }));
    await user.click(await screen.findByRole('button', { name: /Lia Fictícia/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Lia Fictícia' });
    const payment = await within(dialog).findByRole('region', { name: 'Pagamento' });
    expect(await within(payment).findByText('Sem cobrança')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Alterar pagamento' }));
    const charge = await screen.findByRole('dialog', { name: 'Pagamento da consulta' });
    await user.click(within(charge).getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByRole('dialog', { name: 'Lia Fictícia' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Pagamento da consulta' })).not.toBeInTheDocument();
  });

  it('avisa enquanto carrega e mostra a receber sem valor definido', async () => {
    const user = userEvent.setup();
    let release = () => {};
    const wait = new Promise<void>((resolve) => { release = resolve; });
    server.use(
      http.get(base + '/consultations', () => HttpResponse.json({ consultations: [consultation(yesterday)] })),
      http.get(base + '/finance', async () => {
        await wait;
        return HttpResponse.json(finance([entry({ amountCents: null })]));
      }),
    );
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Período anterior' }));
    await user.click(await screen.findByRole('button', { name: /Lia Fictícia/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Lia Fictícia' });
    const payment = await within(dialog).findByRole('region', { name: 'Pagamento' });
    const status = within(payment).getByRole('status');
    expect(status).toHaveTextContent('Carregando o pagamento…');
    release();
    await waitFor(() => expect(status).toHaveTextContent('A receber · sem valor definido'));
    expect(within(dialog).getByRole('button', { name: 'Registrar pagamento' })).toBeInTheDocument();
  });

  it('consulta futura não busca o pagamento e mantém Remarcar e Desmarcar', async () => {
    const user = userEvent.setup();
    let financeCalls = 0;
    server.use(
      http.get(base + '/consultations', () => HttpResponse.json({ consultations: [consultation(tomorrow)] })),
      http.get(base + '/finance', () => {
        financeCalls++;
        return HttpResponse.json(finance([]));
      }),
    );
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Próximo período' }));
    await user.click(await screen.findByRole('button', { name: /Lia Fictícia/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Lia Fictícia' });
    expect(within(dialog).getByRole('button', { name: 'Remarcar' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Desmarcar' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('region', { name: 'Pagamento' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Registrar pagamento' })).not.toBeInTheDocument();
    expect(financeCalls).toBe(0);
  });

  it('erro ao buscar o pagamento não trava a janela', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(base + '/consultations', () => HttpResponse.json({ consultations: [consultation(yesterday)] })),
      http.get(base + '/finance', () => HttpResponse.json({ error: { code: 'INTERNAL', message: 'Erro fictício.' } }, { status: 500 })),
    );
    renderRoute('/consultorio/agenda');
    await user.click(await screen.findByRole('button', { name: 'Período anterior' }));
    await user.click(await screen.findByRole('button', { name: /Lia Fictícia/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Lia Fictícia' });
    expect(await within(dialog).findByText(/Não foi possível carregar o pagamento agora/)).toBeInTheDocument();
    expect(within(dialog).getByRole('region', { name: 'Pagamento' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Registrar pagamento' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
