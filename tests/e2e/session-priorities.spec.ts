import { expect, test } from '@playwright/test';
import { shareAllAreas } from '../fixtures/links.js';
import { users } from '../fixtures/users.js';

test('paciente coloca um registro na pauta e a psicóloga o vê primeiro, mesmo após ler', async ({ browser }) => {
  const patient = await browser.newPage({ viewport: { width: 375, height: 700 } });
  const therapist = await browser.newPage();
  try {
    expect((await patient.request.post('/api/auth/login', { data: users.priorityPatient })).status()).toBe(200);
    expect((await therapist.request.post('/api/auth/login', { data: users.priorityTherapist })).status()).toBe(200);
    const { code } = await (await patient.request.post('/api/link/code')).json();
    expect((await therapist.request.post('/api/links/redeem-code', { data: { code } })).status()).toBe(201);
    await shareAllAreas(patient.request, '/api');

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const earlier = 'Atividade comum fictícia';
    const featured = 'Atividade prioritária fictícia';
    const selectedOther = 'Outra atividade fictícia';
    for (const name of [earlier, featured, selectedOther]) {
      const created = await patient.request.post('/api/activities', { data: { name, activityDate: today, status: 'PLANEJADA' } });
      expect(created.status()).toBe(201);
      const { activity } = await created.json();
      const requested = await patient.request.put(`/api/activities/${activity.id}/read-request`, { data: { requested: true } });
      expect(requested.status()).toBe(200);
    }
    await patient.goto('/registros');
    const mark = patient.getByRole('article', { name: featured }).getByRole('button', { name: 'Quero conversar na próxima sessão' });
    await mark.click();
    await expect(mark).toHaveAttribute('aria-pressed', 'true');

    await therapist.goto('/pacientes');
    await therapist.getByRole('link', { name: /Paciente da Pauta Fictício/ }).click();
    await therapist.getByRole('button', { name: 'Ver os registros para ler' }).click();
    const priority = therapist.getByRole('region', { name: 'Prioridades para a próxima sessão' });
    await expect(priority.getByRole('link', { name: new RegExp(featured) })).toBeVisible();
    await expect(therapist.getByText(featured, { exact: true })).toHaveCount(1);
    await expect(therapist.getByRole('heading', { name: 'Demais registros' })).toBeVisible();
    expect(await priority.evaluate((section) => {
      const later = Array.from(document.querySelectorAll('h3')).find((heading) => heading.textContent === 'Demais registros');
      return Boolean(later && section.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
    })).toBe(true);

    await therapist.setViewportSize({ width: 375, height: 700 });
    await therapist.getByRole('button', { name: 'Selecionar registros' }).click();
    await priority.getByRole('checkbox', { name: new RegExp(featured) }).check();
    await therapist.getByRole('checkbox', { name: new RegExp(selectedOther) }).check();
    await expect(therapist.getByRole('checkbox', { name: new RegExp(earlier) })).not.toBeChecked();
    await therapist.getByRole('button', { name: 'Marcar selecionados como lidos (2)' }).click();
    await therapist.getByRole('dialog').getByRole('button', { name: 'Marcar como lidos' }).click();
    await expect(priority.getByRole('button', { name: /^Marcar como não lido/ })).toBeVisible();
    await expect(therapist.getByRole('article', { name: selectedOther })).toHaveCount(0);
    await expect(therapist.getByRole('article', { name: earlier })).toBeVisible();
    await mark.click();
    await expect(mark).toHaveAttribute('aria-pressed', 'false');
    await therapist.reload();
    await expect(priority).toHaveCount(0);
    await expect(therapist.getByRole('article', { name: earlier })).toBeVisible();
  } finally {
    await patient.context().close();
    await therapist.context().close();
  }
});
