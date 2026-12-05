import { expect, test } from '@playwright/test';
import { shareAllAreas } from '../fixtures/links.js';
import { users } from '../fixtures/users.js';

test('o link copiado abre o cartão após login e deixa de funcionar ao desfazer o vínculo', async ({ browser }) => {
  const patient = await browser.newPage({ viewport: { width: 375, height: 812 } });
  const professional = await browser.newPage();
  try {
    // Simula um aparelho sem o menu de compartilhamento nem permissão de cópia.
    await patient.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    });
    expect((await patient.request.post('/api/auth/login', { data: users.recordSharePatient })).status()).toBe(200);
    expect((await professional.request.post('/api/auth/login', { data: users.recordShareTherapist })).status()).toBe(200);
    const { code } = await (await patient.request.post('/api/link/code')).json();
    expect((await professional.request.post('/api/links/redeem-code', { data: { code } })).status()).toBe(201);
    await shareAllAreas(patient.request, '/api');
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const name = 'Caminhada para compartilhar fictícia';
    const created = await patient.request.post('/api/activities', { data: { name, activityDate: date, status: 'PLANEJADA' } });
    expect(created.status()).toBe(201);
    const { activity } = await created.json();

    await patient.goto('/registros');
    const button = patient.getByRole('article', { name }).getByRole('button', { name: 'Compartilhar registro' });
    await button.click();
    const dialog = patient.getByRole('dialog', { name: 'Compartilhar registro' });
    await dialog.getByRole('radio', { name: /Psicóloga Compartilhamento Fictícia/ }).check();
    await dialog.getByRole('button', { name: 'Copiar mensagem e link' }).click();
    const copied = await dialog.getByRole('textbox', { name: 'Mensagem e link' }).inputValue();
    const [text, url] = copied.split('\n');
    expect(text).toBe('Você recebeu um link do Faísca.');
    expect(new URL(url!).pathname).toMatch(/^\/r\/[0-9a-f-]{36}$/);
    expect(copied).not.toContain(name);
    expect(await dialog.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(375);
    await dialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(button).toBeFocused();

    await professional.context().clearCookies();
    await professional.goto(url!);
    await expect(professional).toHaveURL(/\/entrar\?next=/);
    await professional.getByLabel('E-mail').fill(users.recordShareTherapist.email);
    await professional.getByLabel('Senha', { exact: true }).fill(users.recordShareTherapist.password);
    await professional.getByRole('button', { name: 'Entrar' }).click();
    await expect(professional.getByRole('article', { name })).toBeVisible();
    expect(new URL(professional.url()).hash).toBe(`#registro-${activity.id}`);

    expect((await patient.request.post('/api/link/revoke')).status()).toBe(204);
    await professional.goto(url!);
    await expect(professional.getByRole('heading', { name: 'Link indisponível' })).toBeVisible();
    await expect(professional.getByText(name)).toHaveCount(0);
  } finally {
    await patient.context().close();
    await professional.context().close();
  }
});
