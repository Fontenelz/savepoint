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

test('perfil leva aos seguidores e a quem a pessoa segue', async ({ page }) => {
  await page.goto('/u/demo');
  await page.locator('.hud').getByRole('link', { name: /Seguidores/ }).click();
  await expect(page).toHaveURL(/\/u\/demo\/followers$/);
  // :visible porque o Next mantém a página anterior escondida no DOM (para o voltar ser instantâneo).
  // O número da aba bate com as pessoas listadas (o seed tem menos de 30, uma página só).
  const count = async () => Number((await page.locator('.connections-tabs [aria-current="page"]:visible').innerText()).match(/\d+/)![0]);
  await expect(page.locator('.connection:visible').first()).toBeVisible();
  expect(await page.locator('.connection:visible').count()).toBe(await count());

  await page.locator('.connections-tabs:visible').getByRole('link', { name: /seguindo/ }).click();
  await expect(page).toHaveURL(/\/u\/demo\/following$/);
  await expect(page.locator('.connections-tabs [aria-current="page"]:visible')).toContainText('seguindo');
  await expect(page.locator('.connection:visible').first()).toBeVisible();
  expect(await page.locator('.connection:visible').count()).toBe(await count());
});
