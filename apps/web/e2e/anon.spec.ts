import { expect, test } from '@playwright/test';

test('home pública mostra o Top 10', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Top 10 em alta na comunidade' })).toBeVisible();
  await expect(page.locator('.rank-num').first()).toBeVisible();
});

test('página do jogo abre sem login', async ({ page }) => {
  await page.goto('/games/hollow-knight');
  await expect(page.getByRole('heading', { level: 1, name: 'Hollow Knight' })).toBeVisible();
});

test('senha errada mostra erro e não entra', async ({ page }) => {
  await page.goto('/login');
  await page.locator('input[name="login"]').fill('demo');
  await page.locator('input[name="password"]').fill('senha-errada');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.locator('.form-error')).toContainText('Usuário ou senha incorretos');
  await expect(page).toHaveURL(/\/login/);
});

test('página protegida manda para o login', async ({ page }) => {
  await page.goto('/lists/new');
  await expect(page).toHaveURL(/\/login/);
});
