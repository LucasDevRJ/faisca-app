import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { practiceKey, type PracticePatientInput } from '../features/practice/practice-api';
import { renderRoute } from '../test/render';
import { fakeUser, server } from '../test/server';

const base = '*/api/practice';
const path = '/consultorio/pacientes';
const notice = { version: '2026-12.8', title: 'Privacidade no Consultório', sections: [] };
const id = '00000000-0000-4000-8000-000000000433';
const withoutContent = () => new HttpResponse(null, { status: 204 });

beforeEach(() => {
  server.use(http.get('*/api/auth/me', () => HttpResponse.json({
    user: { ...fakeUser, profiles: { patient: false, therapist: true }, professionalKind: 'PSICOLOGIA', isPracticeInvited: true },
  })));
});

describe('Consultório → Pacientes', () => {
  it('faz o aceite específico antes de carregar as fichas e cria, edita e arquiva pelo fluxo normal', async () => {
    const user = userEvent.setup();
    let accepted = false;
    let requests = 0;
    let patient: PracticePatientInput | undefined;
    server.use(
      http.get(base + '/privacy', () => HttpResponse.json({ ...notice, accepted })),
      http.put(base + '/privacy', async ({ request }) => {
        expect(await request.json()).toEqual({ version: notice.version, accepted: true });
        accepted = true;
        return withoutContent();
      }),
      http.get(base + '/patients', () => {
        requests += 1;
        return HttpResponse.json({ patients: patient ? [{ id, name: patient.name, linkStatus: 'UNLINKED' }] : [] });
      }),
      http.post(base + '/patients', async ({ request }) => {
        patient = await request.json() as PracticePatientInput;
        return HttpResponse.json({ id }, { status: 201 });
      }),
      http.get(base + '/patients/' + id, () => patient
        ? HttpResponse.json({ id, ...patient, linkStatus: 'UNLINKED', linkedPatientId: null })
        : HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'Você não tem acesso a esta ficha.' } }, { status: 403 })),
      http.patch(base + '/patients/' + id, async ({ request }) => {
        patient = await request.json() as PracticePatientInput;
        return withoutContent();
      }),
      http.get(base + '/finance', ({ request }) => {
        expect(new URL(request.url).searchParams.get('practicePatientId')).toBe(id);
        return HttpResponse.json({
          month: '2026-12', entries: [],
          summary: { receivedCents: 0, pendingCents: 0, pendingWithoutAmount: 0, pendingCount: 0, paidCount: 0, waivedCount: 0 },
          openBalance: { count: 2, cents: 30000, withoutAmount: 0, overdueCount: 0 },
        });
      }),
      http.put(base + '/patients/' + id + '/archive', () => {
        patient = undefined;
        return withoutContent();
      }),
    );
    const { router } = renderRoute(path);
    expect(await screen.findByRole('heading', { name: notice.title })).toBeInTheDocument();
    expect(requests).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Aceitar e abrir o Consultório' }));
    await user.click(await screen.findByRole('button', { name: 'Nova ficha' }));
    const name = screen.getByRole('textbox', { name: 'Nome ou apelido' });
    expect(name).toHaveFocus();
    await user.type(name, 'Lia Fictícia');
    await user.click(screen.getByRole('button', { name: 'Salvar ficha' }));
    expect(await screen.findByRole('heading', { name: 'Lia Fictícia' })).toBeInTheDocument();
    expect(patient).toEqual({ name: 'Lia Fictícia', contact: null, observation: null, sessionFeeCents: null });
    expect(await screen.findByText(/R\$\s300,00/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver pagamentos desta ficha' })).toHaveAttribute('href', `/consultorio/financeiro?ficha=${id}`);
    await user.click(screen.getByRole('button', { name: 'Editar ficha' }));
    await user.type(screen.getByRole('textbox', { name: 'Contato (opcional)' }), 'lia@faisca.test');
    const fee = screen.getByRole('textbox', { name: 'Valor da sessão (opcional)' });
    await user.type(fee, '150,0');
    await user.click(screen.getByRole('button', { name: 'Salvar ficha' }));
    expect(await screen.findByText('lia@faisca.test')).toBeInTheDocument();
    expect(patient).toMatchObject({ contact: 'lia@faisca.test', sessionFeeCents: 15000 });
    expect(screen.getByText(/R\$\s150,00/)).toBeInTheDocument();
    await act(() => router.navigate(path));
    await user.click(await screen.findByRole('button', { name: 'Arquivar ficha' }));
    const dialog = await screen.findByRole('dialog', { name: 'Arquivar ficha' });
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar arquivamento' }));
    expect(await screen.findByText('Nenhuma ficha ativa.')).toBeInTheDocument();
    expect(screen.getByText('Ficha arquivada.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova ficha' })).toHaveFocus();
    expect(screen.queryByText('lia@faisca.test')).not.toBeInTheDocument();
  });

  it('remove lista e detalhe quando a API revoga o acesso na mesma sessão', async () => {
    let revoked = false;
    server.use(
      http.get(base + '/privacy', () => revoked
        ? HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'Você não tem acesso ao Consultório.' } }, { status: 403 })
        : HttpResponse.json({ ...notice, accepted: true })),
      http.get(base + '/patients', () => HttpResponse.json({ patients: [{ id, name: 'Lia Fictícia', linkStatus: 'UNLINKED' }] })),
      http.get(base + '/patients/' + id, () =>
        HttpResponse.json({ id, name: 'Lia Fictícia', contact: 'lia@faisca.test', observation: null, sessionFeeCents: null, linkStatus: 'UNLINKED', linkedPatientId: null })),
      http.get(base + '/finance', () => HttpResponse.json({
        month: '2026-12', entries: [],
        summary: { receivedCents: 0, pendingCents: 0, pendingWithoutAmount: 0, pendingCount: 0, paidCount: 0, waivedCount: 0 },
        openBalance: { count: 0, cents: 0, withoutAmount: 0, overdueCount: 0 },
      })),
    );
    const { queryClient } = renderRoute(path + '/' + id);
    expect(await screen.findByText('lia@faisca.test')).toBeInTheDocument();
    revoked = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: [...practiceKey(fakeUser.id), 'notice'] });
    });
    expect(await screen.findByText('Você não tem acesso ao Consultório.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('lia@faisca.test')).not.toBeInTheDocument());
    expect(screen.queryByRole('navigation', { name: 'Fichas ativas' })).not.toBeInTheDocument();
  });
});
