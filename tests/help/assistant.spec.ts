import { expect, test } from '@playwright/test';
import { users } from '../fixtures/users.js';

for (const [name, account, path] of [
  ['paciente', users.helpPatient, '/registros'],
  ['profissional', users.helpProfessional, '/pacientes'],
] as const) {
  test(`ajuda com aceite e fontes para ${name} no celular e no computador`, async ({ page }) => {
    expect((await page.request.post('/api/auth/login', { data: account })).status()).toBe(200);
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: width === 375 ? 640 : 900 });
      await page.goto(path);
      const open = page.getByRole('button', { name: 'Abrir ajuda com IA' });
      const panel = page.getByRole('dialog', { name: 'Faísquinha' });
      const question = panel.getByRole('textbox', { name: 'Sua dúvida sobre o aplicativo' });
      await expect(panel).not.toBeVisible();
      await open.click();
      const send = panel.getByRole('button', { name: 'Autorizar e enviar' });
      await expect(send).toBeDisabled();
      // Os atalhos ficam por tema (DEC-165): ligar registros está em Organizar.
      await panel.getByRole('button', { name: 'Organizar' }).click();
      await expect(panel.getByRole('button', { name: 'Organizar' })).toHaveAttribute('aria-pressed', 'true');
      await panel.getByRole('button', { name: 'Como ligo dois registros?' }).click();
      await expect(question).toHaveValue('Como ligo dois registros?');
      await send.click();
      await expect(panel.getByRole('log')).toContainText('Como ligo dois registros?');
      const source = panel.getByRole('navigation', { name: 'Fontes da resposta' }).getByRole('link');
      await expect(source).toHaveAttribute('href', '/como-funciona#ligar-registros');
      await expect(send).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await source.click();
      await expect(page).toHaveURL(/#ligar-registros$/);
      await expect(page.locator('#ligar-registros')).toBeFocused();
      await expect(panel).not.toBeVisible();
      await open.click();
      await expect(question).toHaveValue('');
    }
  });
}
