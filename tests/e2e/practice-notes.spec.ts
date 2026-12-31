import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { API_URL } from '../fixtures/urls.js';
import { users } from '../fixtures/users.js';

// Registros de sessão contra a API real (DEC-193, DEC-196, DEC-200): a senha, o cookie próprio, a cifra e as
// versões, como a psicóloga usaria, com o PDF e a ficha arquivada (DEC-201, DEC-205). Conta só deste arquivo.
test('a psicóloga abre os registros com a senha, escreve, finaliza, corrige, baixa, arquiva e tranca', async ({ page }) => {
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

  // A cópia para o paciente, com a senha de novo. A janela conta o que vai nela.
  await section.getByRole('button', { name: 'Cópia para o paciente' }).click();
  dialog = page.getByRole('dialog', { name: 'Cópia para o paciente' });
  await expect(dialog.getByText(/^1 registro finalizado\./)).toBeVisible();
  await dialog.getByLabel('Sua senha').fill('senha-que-nao-confere');
  await dialog.getByRole('button', { name: 'Baixar PDF' }).click();
  await expect(dialog.getByText('A senha não confere.')).toBeVisible();
  await dialog.getByLabel('Sua senha').fill(account.password);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Baixar PDF' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^faisca-copia-paciente-\d{4}-\d{2}-\d{2}\.pdf$/);
  expect((await readFile(await download.path())).subarray(0, 5).toString()).toBe('%PDF-');
  await expect(section.getByText('PDF disponível nos downloads.')).toBeVisible();

  // Arquivada, a ficha sai da lista e só se lê, até ser reativada.
  await page.getByRole('button', { name: 'Arquivar ficha' }).click();
  await page.getByRole('button', { name: 'Confirmar arquivamento' }).click();
  await expect(page.getByText('Nenhuma ficha ativa.')).toBeVisible();
  await page.getByRole('button', { name: 'Arquivadas' }).click();
  await page.getByRole('link', { name: /Ana Fictícia/ }).click();
  await expect(section.getByText('Anotação fictícia corrigida.')).toBeVisible();
  await expect(section.getByRole('button', { name: 'Corrigir' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reativar ficha' }).click();
  await expect(section.getByRole('button', { name: 'Corrigir' })).toBeVisible();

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
