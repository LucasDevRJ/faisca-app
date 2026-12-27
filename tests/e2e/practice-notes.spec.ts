import { expect, test } from '@playwright/test';
import { API_URL } from '../fixtures/urls.js';
import { users } from '../fixtures/users.js';

// Registros de sessão contra a API real (DEC-193, DEC-196, DEC-200): a senha, o cookie próprio, a cifra e as
// versões, como a psicóloga usaria. Conta só deste arquivo.
test('a psicóloga abre os registros com a senha, escreve, finaliza, corrige e tranca', async ({ page }) => {
  const account = users.practiceNotes;
  expect((await page.request.post('/api/auth/login', { data: account })).status()).toBe(200);
  expect((await page.request.post('/api/auth/2fa/setup', { data: { password: account.password, method: 'EMAIL' } })).status()).toBe(200);
  const mail = await page.request.get(`${API_URL}/__test__/emails/latest`, { params: { to: account.email } });
  const otp = /é (\d{6})\./.exec(((await mail.json()) as { text: string }).text)?.[1];
  expect((await page.request.post('/api/auth/2fa/setup/confirm', { data: { method: 'EMAIL', otp } })).status()).toBe(200);
  const { version } = (await (await page.request.get('/api/practice/privacy')).json()) as { version: string };
  expect((await page.request.put('/api/practice/privacy', { data: { version, accepted: true } })).status()).toBe(204);
  const created = await page.request.post('/api/practice/patients', {
    data: { name: 'Ana Fictícia', contact: null, observation: null, sessionFeeCents: null },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  // Trancada, a API não entrega nada, mesmo com a sessão aberta.
  expect((await page.request.get(`/api/practice/patients/${id}/notes`)).status()).toBe(403);
  await page.goto(`/consultorio/pacientes/${id}`);
  const section = page.getByRole('region', { name: 'Registros da sessão' });
  await section.getByLabel('Sua senha').fill(account.password);
  await section.getByRole('button', { name: 'Abrir registros' }).click();
  await expect(section.getByText('Nenhum registro nesta ficha.')).toBeVisible();

  await section.getByRole('button', { name: 'Novo registro' }).click();
  let dialog = page.getByRole('dialog', { name: 'Novo registro' });
  await dialog.getByLabel('Dia do atendimento').fill('2026-03-10');
  await dialog.getByRole('textbox', { name: 'Registro' }).fill('Primeira anotação fictícia.');
  await dialog.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect(section.getByText('Primeira anotação fictícia.')).toBeVisible();

  await section.getByRole('button', { name: 'Continuar escrevendo' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Finalizar' }).click();
  await dialog.getByRole('button', { name: 'Finalizar' }).click();
  await expect(section.getByText('Registro finalizado.')).toBeVisible();
  await expect(section.getByRole('button', { name: 'Apagar rascunho' })).toHaveCount(0);

  await section.getByRole('button', { name: 'Corrigir' }).click();
  await dialog.getByRole('textbox', { name: 'Registro' }).fill('Anotação fictícia corrigida.');
  await dialog.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(section.getByText('Anotação fictícia corrigida.')).toBeVisible();
  await section.getByRole('button', { name: 'Ver versões anteriores' }).click();
  await expect(dialog.getByText('Primeira anotação fictícia.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Fechar' }).click();

  // Aberto neste aparelho, recarregar a página não pede a senha de novo.
  await page.reload();
  await expect(section.getByText('Anotação fictícia corrigida.')).toBeVisible();
  await section.getByRole('button', { name: 'Trancar' }).click();
  await expect(section.getByLabel('Sua senha')).toBeVisible();
  await expect(section.getByText('Anotação fictícia corrigida.')).toHaveCount(0);
  await expect.poll(async () => (await page.request.get(`/api/practice/patients/${id}/notes`)).status()).toBe(403);
  await page.reload();
  await expect(section.getByLabel('Sua senha')).toBeVisible();
});
