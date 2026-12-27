import { expect, request, test } from '@playwright/test';
import { API_URL } from '../fixtures/urls.js';
import { users } from '../fixtures/users.js';

test('seleciona áreas do PDF no computador e celular e baixa o documento', async ({ page }, testInfo) => {
  const api = await request.newContext({ baseURL: API_URL });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const next = new Date(new Date(`${today}T00:00:00Z`).getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
  try {
    expect((await api.post('/auth/login', { data: users.pdfScreenPatient })).status()).toBe(200);
    expect((await api.put('/appointments/schedule', { data: { startDate: next, time: '14:00', frequency: 'SEMANAL' } })).status()).toBe(200);
    expect((await api.post('/activities', { data: { activityDate: today, name: 'Leitura fictícia para o PDF', status: 'PLANEJADA' } })).status()).toBe(201);
  } finally { await api.dispose(); }

  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(users.pdfScreenPatient.email);
  await page.getByLabel('Senha', { exact: true }).fill(users.pdfScreenPatient.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/registros$/);
  const trigger = page.getByRole('button', { name: 'Gerar PDF do ciclo' });
  const modal = page.getByRole('dialog', { name: 'Gerar PDF do ciclo' });
  await trigger.click();
  await expect(modal.getByRole('checkbox', { name: 'Atividades' })).toBeChecked();
  await expect(modal.getByText(/O PDF contém informações privadas/)).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('pdf-computador.png') });
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(trigger).toBeFocused();

  await page.setViewportSize({ width: 375, height: 812 });
  await trigger.click();
  await expect(modal.getByRole('checkbox', { name: 'Atividades' })).toBeChecked();
  await expect(modal).toBeVisible();
  await expect(modal.getByText(/O PDF contém informações privadas/)).toBeInViewport();
  expect(await modal.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('pdf-celular.png') });
  for (const checkbox of await modal.getByRole('checkbox').all()) {
    const isActivity = await checkbox.evaluate((element) => element.closest('label')?.textContent?.trim() === 'Atividades');
    if (!isActivity) await checkbox.uncheck();
  }
  const download = page.waitForEvent('download');
  await modal.getByRole('button', { name: 'Baixar PDF' }).click();
  expect((await download).suggestedFilename()).toBe('faisca-registros-ciclo.pdf');
  await expect(modal).not.toBeVisible();
});
