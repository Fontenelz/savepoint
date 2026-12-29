import { execSync } from 'node:child_process';

/** Aplica as migrations no banco de testes antes de tudo. Recusa qualquer banco sem "test" no nome. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgresql://savepoint:savepoint@localhost:5433/savepoint_test';
  const name = new URL(url).pathname.slice(1);
  if (!/test/i.test(name)) throw new Error(`Banco de testes precisa ter "test" no nome (recebi "${name}")`);
  execSync('pnpm exec prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
}
