import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { renderRoute } from '../test/render';
import { apiError, fakeUser, server } from '../test/server';

const shareId = '00000000-0000-4000-8000-000000000026';
const therapist = http.get('*/api/auth/me', () => HttpResponse.json({
  user: { ...fakeUser, profiles: { patient: false, therapist: true } },
}));

it('preserva o endereço protegido ao pedir login', async () => {
  const { router } = renderRoute(`/r/${shareId}`);
  await waitFor(() => {
    expect(router.state.location.pathname).toBe('/entrar');
    expect(new URLSearchParams(router.state.location.search).get('next')).toBe(`/r/${shareId}`);
  });
});

it('abre o registro no período e na aba certos após a verificação', async () => {
  const patientId = '00000000-0000-4000-8000-000000000027';
  const id = '00000000-0000-4000-8000-000000000028';
  server.use(
    therapist,
    http.get(`*/api/record-shares/${shareId}`, () => HttpResponse.json({
      patientId, record: { id, type: 'THOUGHT_RECORD', date: '2026-12-04' },
    })),
    http.get(`*/api/therapist/patients/${patientId}`, () => apiError(403, 'FORBIDDEN', 'Acesso indisponível')),
  );
  const { router } = renderRoute(`/r/${shareId}`);
  await waitFor(() => expect(router.state.location).toMatchObject({
    pathname: `/pacientes/${patientId}`,
    search: '?semana=2026-11-30&meses=3&ate=2026-12-04&aba=pensamentos',
    hash: `#registro-${id}`,
  }));
});

it('exibe uma recusa genérica sem dados da API', async () => {
  server.use(therapist, http.get(`*/api/record-shares/${shareId}`, () => apiError(403, 'RECORD_SHARE_UNAVAILABLE', 'Detalhe interno fictício')));
  renderRoute(`/r/${shareId}`);
  expect(await screen.findByRole('heading', { name: 'Link indisponível' })).toBeInTheDocument();
  expect(screen.queryByText('Detalhe interno fictício')).toBeNull();
});
