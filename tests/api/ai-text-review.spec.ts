import { expect, test } from '@playwright/test';
import { users } from '../fixtures/users.js';

// Autorização da revisão leve opcional com IA (DEC-160, issue #422) contra a API de testes.
// No servidor E2E a flag começa desligada: validamos 401 sem sessão, 403 para terapeuta e CSRF
// ausente, e 503 AI_TEXT_REVIEW_DISABLED para paciente autorizado.

const VALID_PAYLOAD = {
  text: 'hoje foi mto cansativo mas consegui concluir a atividade ficticia',
  field: 'ACTIVITY_OBSERVATION',
  consentVersion: 'ai-own-records-2026-12-04',
  accepted: true,
};

test('revisão leve com IA exige sessão, perfil paciente e CSRF; desligada responde 503 ao paciente', async ({
  playwright,
  baseURL,
}) => {
  const anon = await playwright.request.newContext({ baseURL });
  const patient = await playwright.request.newContext({ baseURL });
  const therapist = await playwright.request.newContext({ baseURL });

  try {
    // Sem sessão: 401 em todas as rotas.
    expect((await anon.get('/ai-text-review/csrf')).status()).toBe(401);
    expect((await anon.post('/ai-text-review/review', { data: VALID_PAYLOAD })).status()).toBe(401);

    // Conta só de terapeuta: 403 PATIENT_PROFILE_REQUIRED (regra 1).
    expect((await therapist.post('/auth/login', { data: users.therapist })).status()).toBe(200);
    expect((await therapist.get('/ai-text-review/csrf')).status()).toBe(403);
    expect((await therapist.post('/ai-text-review/review', { data: VALID_PAYLOAD })).status()).toBe(403);

    // Paciente: obtém CSRF (200); sem cabeçalho CSRF recebe 403; com CSRF e flag desligada recebe 503.
    expect((await patient.post('/auth/login', { data: users.patient })).status()).toBe(200);
    const csrfRes = await patient.get('/ai-text-review/csrf');
    expect(csrfRes.status()).toBe(200);
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    expect(csrfToken).toMatch(/^[a-f0-9]{64}$/);

    expect((await patient.post('/ai-text-review/review', { data: VALID_PAYLOAD })).status()).toBe(403);

    const disabledRes = await patient.post('/ai-text-review/review', {
      data: VALID_PAYLOAD,
      headers: { 'X-CSRF-Token': csrfToken },
    });
    expect(disabledRes.status()).toBe(503);
    const body = (await disabledRes.json()) as { error: { code: string } };
    expect(body.error.code).toBe('AI_TEXT_REVIEW_DISABLED');
  } finally {
    await anon.dispose();
    await patient.dispose();
    await therapist.dispose();
  }
});
