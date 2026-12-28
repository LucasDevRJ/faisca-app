import { expect, request, test } from '@playwright/test';
import { API_URL } from '../fixtures/urls.js';
import { users } from '../fixtures/users.js';

test('cópia da conta exige confirmação própria e tem autorização de uso único', async () => {
  const base = '/account/export';
  const patient = await request.newContext({ baseURL: API_URL });
  const professional = await request.newContext({ baseURL: API_URL });
  try {
    expect((await patient.get(`${base}/download`)).status()).toBe(401);
    expect((await patient.post('/auth/login', { data: users.exportPatient })).status()).toBe(200);
    expect((await professional.post('/auth/login', { data: users.exportProfessional })).status()).toBe(200);
    expect((await patient.get(`${base}/download`)).status()).toBe(403);
    for (const [context, user] of [[patient, users.exportPatient], [professional, users.exportProfessional]] as const) {
      const csrf = await (await context.get(`${base}/csrf`)).json();
      const headers = { 'X-CSRF-Token': csrf.csrfToken };
      expect((await context.post(`${base}/authorize`, { headers, data: { password: user.password, scope: 'account' } })).status()).toBe(204);
      const zip = await context.get(`${base}/download`);
      expect(zip.status()).toBe(200);
      expect(zip.headers()['content-disposition']).toContain('faisca-meus-dados.zip');
      expect(zip.headers()['cache-control']).toContain('no-store');
      expect((await zip.body()).subarray(0, 2).toString()).toBe('PK');
      expect((await context.get(`${base}/download`)).status()).toBe(403);
    }
  } finally { await patient.dispose(); await professional.dispose(); }
});
