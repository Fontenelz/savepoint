import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta no navegador (Chromium headless).
 * - Local: com o `pnpm dev` rodando (web :3000 + api :3333), reaproveita os servidores.
 * - CI: sobe a API compilada e o web em modo dev contra um banco com o seed (ver ci.yml).
 *   Modo dev porque o BotID bloqueia login/cadastro num `next start` fora da Vercel.
 * Login: o projeto "setup" entra pela tela de login com a conta demo e guarda a sessão.
 */
const CI = !!process.env.CI;
const session = 'e2e/.auth/demo.json';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/.results',
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: CI ? [['github'], ['html', { open: 'never', outputFolder: 'e2e/.report' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'pt-BR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'anonimo', testMatch: /anon\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'desktop',
      testMatch: /logado\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState: session },
    },
    {
      name: 'celular',
      testMatch: /celular\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices['Pixel 7'], storageState: session },
    },
  ],
  webServer: [
    {
      command: CI ? 'node ../api/dist/main.js' : 'pnpm --filter @savepoint/api dev',
      url: 'http://localhost:3333/api/home',
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
    {
      command: 'pnpm dev',
      url: 'http://localhost:3000',
      reuseExistingServer: !CI,
      timeout: 180_000,
    },
  ],
});
