import { PrismaService } from '../src/core/prisma.service';

/** Cliente do banco de testes (DATABASE_URL vem do vitest.config.ts). */
export const prisma = new PrismaService();

let tables: string[] | null = null;

/** Esvazia todas as tabelas (menos a das migrations). Chamar no beforeEach de cada arquivo. */
export async function resetDb() {
  const db = new URL(process.env.DATABASE_URL!).pathname.slice(1);
  if (!/test/i.test(db)) throw new Error(`resetDb recusado fora do banco de testes (${db})`);
  tables ??= (
    await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename::text AS tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  ).map((t) => `"${t.tablename}"`);
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.join(', ')} RESTART IDENTITY CASCADE`);
}

let n = 0;

export function createUser(data: { username?: string; passwordHash?: string | null } = {}) {
  n++;
  const username = data.username ?? `user${n}`;
  return prisma.user.create({
    data: { username, email: `${username}@teste.dev`, displayName: `Pessoa ${n}`, passwordHash: data.passwordHash ?? null },
  });
}

export function createGame(title = `Jogo ${++n}`) {
  return prisma.game.create({ data: { title, slug: `${title.toLowerCase().replace(/\W+/g, '-')}-${n}` } });
}
