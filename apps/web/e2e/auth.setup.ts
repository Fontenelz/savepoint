import { expect, test as setup } from '@playwright/test';

/** Entra pela tela de login (o caminho real, com Server Action) e guarda o cookie da sessão. */
setup('login com a conta demo', async ({ page }) => {
  await page.goto('/login');
  await page.locator('input[name="login"]').fill('demo');
  await page.locator('input[name="password"]').fill('savepoint123');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL('/');
  await expect(page.locator('.menu-trigger')).toBeVisible();
  await page.context().storageState({ path: 'e2e/.auth/demo.json' });
});
