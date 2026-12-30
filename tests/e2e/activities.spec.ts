import { expect, test, type Locator, type Page } from '@playwright/test';
import { users } from '../fixtures/users.js';

// Registro de atividades no navegador, passando pelo proxy /api do Vite até a API de testes.
// Usa uma paciente semeada só para estes testes; cada teste tem atividades com nomes próprios.

async function login(page: Page, { email, password }: { email: string; password: string }) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/registros$/);
}

// Escolhe a nota pelo teclado, como no celular com leitor de tela: Home vai ao 0 e cada
// seta soma 1.
async function setScore(slider: Locator, value: number) {
  await slider.focus();
  await slider.press('Home');
  for (let i = 0; i < value; i += 1) await slider.press('ArrowRight');
  await expect(slider).toHaveValue(String(value));
}

test('planejar, contar como foi e ver a atividade feita na semana', async ({ page }, testInfo) => {
  await login(page, users.records);
  const name = testInfo.retry ? `Caminhada no parque ${testInfo.retry}` : 'Caminhada no parque';

  await page.getByRole('button', { name: 'Nova atividade' }).click();
  const create = page.getByRole('dialog', { name: 'Nova atividade' });
  await create.getByLabel('O que você vai fazer (ou fez)?').fill(name);
  await create.getByRole('button', { name: 'Salvar' }).click();
  await expect(create).toBeHidden();

  const card = page.getByRole('article', { name, exact: true });
  await expect(card.getByText('Planejada')).toBeVisible();

  await card.getByRole('button', { name: 'Conta como foi?' }).click();
  const complete = page.getByRole('dialog', { name: 'Conta como foi?' });
  await setScore(complete.getByLabel('Vontade antes de fazer'), 2);
  await setScore(complete.getByLabel('Prazer'), 7);
  await setScore(complete.getByLabel('Realização'), 8);
  await complete.getByLabel('Quer anotar algo? (opcional)', { exact: true }).fill('Foi melhor do que eu esperava.');
  await complete.getByRole('button', { name: 'Salvar' }).click();
  await expect(complete).toBeHidden();

  // Atividade finalizada: ficam as ações que não mudam o registro.
  await expect(card.getByText('Feita', { exact: true }).first()).toBeVisible();
  await expect(card.getByText('Foi melhor do que eu esperava.')).toBeVisible();
  await expect(card.getByRole('button')).toHaveCount(5);
  await expect(card.getByRole('button', { name: 'Adicionar fotos' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Quero conversar na próxima sessão' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Compartilhar registro' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Ligar a outro registro' })).toBeVisible();
  await expect(page.getByText('Como foram as atividades feitas')).toBeVisible();

  // O aceite novo libera as opções da galeria, sem editar a atividade finalizada.
  await card.getByRole('button', { name: 'Liberar opções dos anexos' }).click();
  const consent = page.getByRole('dialog', { name: 'Imagens e GIFs da atividade' });
  await consent.getByRole('checkbox', { name: /Li e concordo/ }).check();
  await consent.getByRole('button', { name: 'Aceitar e continuar' }).click();
  await expect(consent).toBeHidden();
  await card.getByRole('button', { name: 'Adicionar fotos' }).click();
  const media = page.getByRole('dialog', { name: 'Adicionar fotos' });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWOYtnk2HDEQxwEAEpEeQWLKdnIAAAAASUVORK5CYII=', 'base64');
  await media.getByLabel('Arquivos de imagem ou GIF').setInputFiles([
    { name: 'uma.png', mimeType: 'image/png', buffer: png },
    { name: 'duas.png', mimeType: 'image/png', buffer: png },
  ]);
  await expect(media.getByText('2 de 10 anexos')).toBeVisible();
  await media.getByLabel('Opções de duas.png').click();
  await media.getByRole('checkbox', { name: /Pôr aviso de conteúdo sensível/ }).check();
  await media.getByRole('button', { name: 'Anexar arquivos' }).click();
  await expect(media).toBeHidden();
  await expect(card.getByText('2 anexos', { exact: true })).toBeVisible();
  await expect(card.getByText('Conteúdo sensível', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Remover anexo 2' }).click();
  const remove = page.getByRole('dialog', { name: 'Remover anexo?' });
  await remove.getByRole('button', { name: 'Remover anexo' }).click();
  await expect(card.getByText('1 anexo', { exact: true })).toBeVisible();

  // Continua lá depois de recarregar: veio da API, não do estado da tela.
  await page.reload();
  await expect(card.getByText('Feita', { exact: true }).first()).toBeVisible();
});

test('registrar, no dia de hoje, algo que não aconteceu', async ({ page }, testInfo) => {
  await login(page, users.records);
  const name = testInfo.retry ? `Academia ${testInfo.retry}` : 'Academia';

  await page.getByRole('button', { name: 'Nova atividade' }).click();
  const create = page.getByRole('dialog', { name: 'Nova atividade' });
  await create.getByLabel('O que você vai fazer (ou fez)?').fill(name);
  await create.getByRole('radio', { name: /Não aconteceu/ }).check();
  await create.getByLabel('Quer anotar algo? (opcional)', { exact: true }).fill('Fiquei sem energia.');
  await create.getByRole('button', { name: 'Salvar' }).click();
  await expect(create).toBeHidden();

  const card = page.getByRole('article', { name, exact: true });
  await expect(card.getByText('Não aconteceu', { exact: true }).first()).toBeVisible();
  await expect(card.getByRole('button')).toHaveCount(3);
  await expect(card.getByRole('button', { name: 'Quero conversar na próxima sessão' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Compartilhar registro' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Ligar a outro registro' })).toBeVisible();
});

test('navegar para a semana anterior e voltar', async ({ page }) => {
  await login(page, users.records);

  await page.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(page).toHaveURL(/\/registros\?semana=\d{4}-\d{2}-\d{2}$/);
  await page.getByRole('button', { name: 'Voltar para esta semana' }).click();
  await expect(page).toHaveURL(/\/registros$/);
});

test.describe('no celular (360px)', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test('"Nova atividade" e "Salvar" ficam ao alcance, mesmo depois de rolar', async ({ page }) => {
    await login(page, users.records);

    // O botão flutua: continua na tela depois de rolar até o fim da semana.
    await page.mouse.wheel(0, 5000);
    const newActivity = page.getByRole('button', { name: 'Nova atividade' });
    await expect(newActivity).toBeInViewport();

    // O formulário mais longo ("Já fiz"): o Salvar fica visível sem rolar o painel.
    await newActivity.click();
    const create = page.getByRole('dialog', { name: 'Nova atividade' });
    await create.getByRole('radio', { name: /Já fiz/ }).check();
    await expect(create.getByRole('button', { name: 'Salvar' })).toBeInViewport();
    await expect(create.getByRole('button', { name: 'Cancelar' })).toBeInViewport();

    // Nada vaza para os lados.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});
