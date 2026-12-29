import { expect, test } from '@playwright/test';

test('folha de ações abre e fecha no celular', async ({ page }) => {
  await page.goto('/games/hollow-knight');
  const sheet = page.locator('dialog.sheet');
  await page.locator('.sheet-bar').click();
  await expect(sheet).toHaveJSProperty('open', true);
  await sheet.getByRole('button', { name: 'Concluído' }).click();
  // Fecha depois da animação de mola (Motion).
  await expect(sheet).toHaveJSProperty('open', false);
});

test('sem rolagem lateral na home e na página do jogo', async ({ page }) => {
  for (const url of ['/', '/games/hollow-knight']) {
    await page.goto(url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, url).toBeLessThanOrEqual(0);
  }
});
