import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderRoute } from '../../test/render';
import { fakeAgenda, fakePeriodSummary, fakeUser, loggedIn, server } from '../../test/server';
import { CycleReportButton } from './cycle-report-button';
import * as reportApi from './cycle-report-api';

const fixture = {
  period: { from: '2026-12-16', to: '2026-12-23', sessionDate: '2026-12-23', sessionTime: '14:00', truncated: false },
  revision: 'a'.repeat(64), areas: [{ id: 'ACTIVITIES', label: 'Atividades' }, { id: 'THOUGHT_RECORDS', label: 'Pensamentos' }],
};

const PATIENT_ID = '00000000-0000-4000-8000-00000000000a';

function professionalPage(kind: 'PSICOLOGIA' | 'PSIQUIATRIA', hasAgenda: boolean) {
  const base = `*/api/therapist/patients/${PATIENT_ID}`;
  server.use(
    http.get('*/api/auth/me', () => HttpResponse.json({ user: { ...fakeUser, profiles: { patient: false, therapist: true } } })),
    http.get(base, () => HttpResponse.json({
      patient: { id: PATIENT_ID, name: 'Pessoa Fictícia', email: 'pdf@faisca.test', linkedAt: '2026-09-01T15:00:00.000Z', avatarVersion: null },
      today: fixture.period.from, lastAppointment: null, nextAppointment: null, agendaStatus: 'SEM_AGENDA', pause: null,
      highlight: { from: fixture.period.from, to: fixture.period.to, reason: 'LAST_7_DAYS' },
      access: { kind, sharedAreas: ['ACTIVITIES', ...(hasAgenda ? ['APPOINTMENTS'] : [])] },
    })),
    http.get(`${base}/cycle`, () => HttpResponse.json({ today: fixture.period.from, cycle: null })),
    http.get(`${base}/appointments`, () => HttpResponse.json(fakeAgenda())),
    http.get(`${base}/activities`, () => HttpResponse.json({ activities: [] })),
    http.get(`${base}/period-summary`, () => HttpResponse.json(fakePeriodSummary())),
    http.get(`${base}/records/cycle-report`, () => HttpResponse.json(fixture)),
  );
}

afterEach(() => vi.restoreAllMocks());

describe('PDF do ciclo', () => {
  it('abre pelos registros, seleciona áreas e baixa o PDF com data brasileira', async () => {
    server.use(loggedIn, http.get('*/api/records/cycle-report', () => HttpResponse.json(fixture)),
      http.get('*/api/records/cycle-report/pdf', ({ request }) => {
        expect(new URL(request.url).searchParams.get('revision')).toBe(fixture.revision);
        expect(new URL(request.url).searchParams.get('areas')).toBe('ACTIVITIES');
        return new HttpResponse('%PDF-1.7', { headers: { 'Content-Type': 'application/pdf' } });
      }));
    const save = vi.spyOn(reportApi, 'saveCycleReport').mockImplementation(() => {});
    const user = userEvent.setup();
    renderRoute('/registros');
    await user.click(await screen.findByRole('button', { name: 'Gerar PDF do ciclo' }));
    const modal = screen.getByRole('dialog', { name: 'Gerar PDF do ciclo' });
    expect(await within(modal).findByText('16/12/2026 a 23/12/2026')).toBeInTheDocument();
    expect(within(modal).getByRole('checkbox', { name: 'Atividades' })).toBeChecked();
    await user.click(within(modal).getByRole('checkbox', { name: 'Pensamentos' }));
    await user.click(within(modal).getByRole('checkbox', { name: 'Atividades' }));
    expect(within(modal).getByRole('button', { name: 'Baixar PDF' })).toBeDisabled();
    await user.click(within(modal).getByRole('checkbox', { name: 'Atividades' }));
    await user.click(within(modal).getByRole('button', { name: 'Baixar PDF' }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(await screen.findByText('PDF disponível nos downloads. Abra o arquivo para ler ou imprimir.')).toBeInTheDocument();
  });

  it('a psicóloga vê somente as áreas retornadas pelo servidor e recebe opções novas quando mudam', async () => {
    const patientId = '00000000-0000-4000-8000-00000000000a';
    const base = `*/api/therapist/patients/${patientId}/records/cycle-report`;
    let changed = false;
    server.use(http.get(base, () => HttpResponse.json(changed ? { ...fixture, revision: 'b'.repeat(64), areas: fixture.areas.slice(0, 1) } : fixture)),
      http.get(`${base}/pdf`, () => {
        changed = true;
        return HttpResponse.json({ error: { code: 'REPORT_CHANGED', message: 'O ciclo mudou.' } }, { status: 409 });
      }));
    const user = userEvent.setup();
    render(<CycleReportButton patientId={patientId} />);
    await user.click(screen.getByRole('button', { name: 'Gerar PDF do ciclo' }));
    expect(await screen.findByRole('checkbox', { name: 'Pensamentos' })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Atividades' }));
    await user.click(screen.getByRole('button', { name: 'Baixar PDF' }));
    expect(await screen.findByText('O acesso ou o ciclo mudou. Confira as opções atualizadas.')).toBeInTheDocument();
    expect(await screen.findByRole('checkbox', { name: 'Atividades' })).not.toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'Pensamentos' })).not.toBeInTheDocument();
  });

  it('orienta quando ainda não há ciclo', async () => {
    server.use(http.get('*/api/records/cycle-report', () => HttpResponse.json({ error: { code: 'REPORT_NO_CYCLE', message: 'Ainda não há um ciclo de consulta para gerar o PDF.' } }, { status: 409 })));
    const user = userEvent.setup();
    render(<CycleReportButton />);
    await user.click(screen.getByRole('button', { name: 'Gerar PDF do ciclo' }));
    expect(await screen.findByText('Ainda não há um ciclo de consulta para gerar o PDF.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Baixar PDF' })).not.toBeInTheDocument();
  });

  it('preserva a seleção quando a atualização falha e a pessoa tenta novamente', async () => {
    let attempts = 0;
    server.use(
      http.get('*/api/records/cycle-report', () => {
        attempts += 1;
        return attempts === 2
          ? HttpResponse.json({ error: { code: 'INTERNAL', message: 'Não foi possível atualizar.' } }, { status: 500 })
          : HttpResponse.json({ ...fixture, revision: (attempts === 1 ? 'a' : 'b').repeat(64) });
      }),
      http.get('*/api/records/cycle-report/pdf', () => HttpResponse.json({ error: { code: 'REPORT_CHANGED', message: 'Ciclo mudou.' } }, { status: 409 })),
    );
    const user = userEvent.setup();
    render(<CycleReportButton />);
    await user.click(screen.getByRole('button', { name: 'Gerar PDF do ciclo' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Pensamentos' }));
    await user.click(screen.getByRole('button', { name: 'Baixar PDF' }));
    expect(await screen.findByText('Não foi possível atualizar.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('checkbox', { name: 'Pensamentos' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Atividades' })).toBeChecked();
  });

  it('mostra o botão na página da psicóloga com a agenda liberada', async () => {
    professionalPage('PSICOLOGIA', true);
    renderRoute(`/pacientes/${PATIENT_ID}`);
    expect(await screen.findByRole('button', { name: 'Gerar PDF do ciclo' })).toBeInTheDocument();
  });

  it.each([['PSICOLOGIA', false], ['PSIQUIATRIA', true]] as const)('não oferece PDF para %s com agenda liberada=%s', async (kind, hasAgenda) => {
    professionalPage(kind, hasAgenda);
    renderRoute(`/pacientes/${PATIENT_ID}`);
    await screen.findByRole('group', { name: 'Tipo de registro' });
    await waitFor(() => expect(document.getElementById('period-title')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Gerar PDF do ciclo' })).not.toBeInTheDocument();
  });
});
