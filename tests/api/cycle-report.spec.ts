import { expect, request as playwrightRequest, test } from '@playwright/test';
import { API_URL } from '../fixtures/urls.js';
import { users } from '../fixtures/users.js';
import { shareAllAreas } from '../fixtures/links.js';

test('PDF do ciclo fica disponível para paciente e psicóloga só com acesso ativo', async () => {
  const patient = await playwrightRequest.newContext({ baseURL: API_URL });
  const therapist = await playwrightRequest.newContext({ baseURL: API_URL });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const next = new Date(new Date(`${today}T00:00:00Z`).getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
  try {
    expect((await patient.post('/auth/login', { data: users.pdfPatient })).status()).toBe(200);
    expect((await therapist.post('/auth/login', { data: users.pdfTherapist })).status()).toBe(200);
    expect((await patient.put('/appointments/schedule', { data: { startDate: next, time: '14:00', frequency: 'SEMANAL' } })).status()).toBe(200);
    expect((await patient.post('/activities', { data: { activityDate: today, name: 'Atividade fictícia do PDF', status: 'PLANEJADA' } })).status()).toBe(201);
    const own = '/records/cycle-report';
    const ownOptions = await (await patient.get(own)).json();
    const params = { revision: ownOptions.revision, areas: 'ACTIVITIES' };
    const ownPdf = await patient.get(`${own}/pdf`, { params });
    expect(ownPdf.status()).toBe(200);
    expect((await ownPdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
    expect(ownPdf.headers()['cache-control']).toBe('no-store');
    const { code } = await (await patient.post('/link/code')).json();
    const redeemed = await therapist.post('/links/redeem-code', { data: { code } });
    expect(redeemed.status()).toBe(201);
    const { patient: linked } = await redeemed.json();
    const path = `/therapist/patients/${linked.id}/records/cycle-report`;
    expect((await therapist.get(path)).status()).toBe(403);
    await shareAllAreas(patient);
    const options = await (await therapist.get(path)).json();
    const query = { revision: options.revision, areas: 'ACTIVITIES' };
    const pdf = await therapist.get(`${path}/pdf`, { params: query });
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
    expect((await patient.post('/link/revoke')).status()).toBe(204);
    expect((await therapist.get(`${path}/pdf`, { params: query })).status()).toBe(403);
  } finally {
    await patient.dispose();
    await therapist.dispose();
  }
});
