import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { addDays, todayInAppZone } from '../features/activities/week';
import { renderRoute } from '../test/render';
import { fakeUser, loggedIn, server } from '../test/server';

describe('Agenda do Consultório', () => {
  it('reutiliza o aviso e permite marcar uma consulta semanal a partir de uma ficha', async () => {
    const user = userEvent.setup();
    const from = todayInAppZone();
    const until = addDays(from, 14);
    let accepted = false;
    let bookings = 0;
    server.use(
      http.get('*/api/auth/me', () => HttpResponse.json({
        user: { ...fakeUser, profiles: { patient: false, therapist: true }, isPracticeInvited: true },
      })),
      http.get('*/api/practice/privacy', () => HttpResponse.json({
        version: '2026-12.11', title: 'Privacidade no Consultório', sections: [], accepted,
      })),
      http.put('*/api/practice/privacy', () => {
        accepted = true;
        return new HttpResponse(null, { status: 204 });
      }),
      http.get('*/api/practice/consultations', () => HttpResponse.json({ consultations: [] })),
      http.get('*/api/practice/patients', () => HttpResponse.json({
        patients: [{ id: 'ficha', name: 'Paciente Fictícia', linkStatus: 'ACTIVE' }],
      })),
      http.post('*/api/practice/consultations', async ({ request }) => {
        expect(await request.json()).toEqual({
          practicePatientId: 'ficha', date: from, time: '14:00', duration: 50, recurrence: { frequency: 'SEMANAL', until },
        });
        bookings++;
        return HttpResponse.json({ count: 3 }, { status: 201 });
      }),
    );
    renderRoute('/consultorio/agenda');
    expect(screen.queryByRole('button', { name: 'Nova consulta' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Aceitar e abrir o Consultório' }));
    await user.click(await screen.findByRole('button', { name: 'Nova consulta' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova consulta' });
    await within(dialog).findByRole('option', { name: 'Paciente Fictícia · com vínculo' });
    await user.selectOptions(within(dialog).getByLabelText('Ficha do paciente'), 'ficha');
    fireEvent.change(within(dialog).getByLabelText('Hora de início'), { target: { value: '14:00' } });
    await user.selectOptions(within(dialog).getByLabelText('Repetição'), 'SEMANAL');
    fireEvent.change(within(dialog).getByLabelText('Última data'), { target: { value: until } });
    await user.click(within(dialog).getByRole('button', { name: 'Salvar consulta' }));
    expect(await screen.findByText('Consultas salvas.')).toBeInTheDocument();
    expect(bookings).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Semana' }));
    expect(screen.getByRole('button', { name: 'Semana' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('mostra o convite na agenda pessoal e só confirma após a resposta do paciente', async () => {
    const user = userEvent.setup();
    let accepted = false;
    server.use(
      loggedIn,
      http.get('*/api/appointments/invitations', () => HttpResponse.json({
        invitations: accepted ? [] : [{
          id: 'convite', professionalName: 'Profissional Fictícia', startsAt: '2026-12-16T17:00:00Z', status: 'PENDING',
        }],
      })),
      http.put('*/api/appointments/invitations/convite', async ({ request }) => {
        expect(await request.json()).toEqual({ decision: 'ACCEPT' });
        accepted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRoute('/consultas');
    expect(await screen.findByText('Enviado por Profissional Fictícia')).toBeInTheDocument();
    expect(accepted).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Aceitar convite' }));
    expect(await screen.findByText('Consulta adicionada à sua agenda.')).toBeInTheDocument();
    expect(accepted).toBe(true);
  });
});
