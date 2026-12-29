import { defineConfig } from 'vitest/config';

/**
 * Testes de integração: os serviços rodam contra um Postgres de verdade (banco só de testes).
 * Local: `savepoint_test` no Postgres do Docker (pnpm db:up). CI: serviço postgres do GitHub Actions.
 * Os arquivos rodam um de cada vez porque todos usam o mesmo banco.
 */
const url = process.env.TEST_DATABASE_URL ?? 'postgresql://savepoint:savepoint@localhost:5433/savepoint_test';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    setupFiles: ['test/env.ts'],
    env: { DATABASE_URL: url, DB_DRIVER: 'pg' },
  },
});
