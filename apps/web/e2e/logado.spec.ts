import { expect, test } from '@playwright/test';

test('menu do usuário abre e leva ao perfil', async ({ page }) => {
  await page.goto('/');
  await page.locator('.menu-trigger').click();
  await page.locator('.menu-panel').getByRole('link', { name: 'Perfil', exact: true }).click();
  await expect(page).toHaveURL('/u/demo');
  await expect(page.getByRole('main').getByText('@demo')).toBeVisible();
});

test('painel de ações aparece na página do jogo', async ({ page }) => {
  await page.goto('/games/celeste');
  await expect(page.locator('.star-input').first()).toBeVisible();
});

/** Fluxo completo do editor: criar, reordenar, salvar, conferir a ordem e excluir (não deixa lixo no banco). */
test('cria, reordena e exclui uma lista', async ({ page }) => {
  const title = `E2E ${Date.now()}`;
  await page.goto('/lists/new');
  await page.getByPlaceholder('Ex.: Jogos pra zerar no fim de semana').fill(title);
  await page.getByText('Lista ranqueada').click();

  const search = page.getByLabel('Buscar jogo para adicionar');
  for (const q of ['Celeste', 'Hades']) {
    await search.fill(q);
    await page.locator('.search-results button', { hasText: q }).first().click();
  }
  const items = page.locator('.builder-item strong');
  await expect(items).toHaveText(['Celeste', 'Hades']);

  // Hades sobe para o 1º lugar.
  await page.locator('.builder-item', { hasText: 'Hades' }).getByRole('button', { name: 'Subir' }).click();
  await expect(items).toHaveText(['Hades', 'Celeste']);

  await page.getByRole('button', { name: 'Criar lista' }).click();
  await page.waitForURL(/\/lists\/(?!new)[^/]+$/);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.locator('.poster-rank')).toHaveText(['1', '2']);
  await expect(page.locator('.grid-posters .poster').first()).toHaveAttribute('aria-label', 'Hades');

  await page.getByRole('link', { name: 'Editar' }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Excluir lista' }).click();
  await page.waitForURL('/u/demo/lists');
  await expect(page.locator('.list-card', { hasText: title })).toHaveCount(0);
});

test('sino leva às notificações', async ({ page }) => {
  await page.goto('/');
  await page.locator('.notif-bell').click();
  await expect(page).toHaveURL('/notificacoes');
  await expect(page.getByRole('heading', { level: 1, name: 'Notificações' })).toBeVisible();
  // Na própria página o contador some.
  await expect(page.locator('.notif-badge')).toHaveCount(0);
});

/** Move a 1ª capa para a direita, confere depois de recarregar e desfaz (o banco volta ao que era). */
test('Top 4: reordenar fica salvo', async ({ page }) => {
  await page.goto('/u/demo');
  const covers = page.locator('.fav-item .poster');
  const order = () => covers.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  await expect(covers.nth(1)).toBeVisible();
  const before = await order();
  const swapped = [before[1], before[0], ...before.slice(2)];

  const moveFirst = async (expected: (string | null)[]) => {
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await page.locator('.fav-item').first().getByRole('button', { name: /para a direita/ }).click();
    await expect.poll(order).toEqual(expected);
    await expect(page.locator('.favorites')).toHaveAttribute('aria-busy', 'false');
    await page.reload();
    await expect.poll(order).toEqual(expected);
  };
  await moveFirst(swapped);
  await moveFirst(before);
});
