import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { CatalogService } from './catalog.service';
import { IgdbProvider } from './providers/igdb.provider';
import { RawgProvider } from './providers/rawg.provider';

/**
 * Importação em massa para o banco local (feita uma vez; o app não depende da fonte depois).
 *
 * pnpm catalog:import                         → 200 jogos mais populares do IGDB
 * pnpm catalog:import --limit 500             → quantidade personalizada
 * pnpm catalog:import --source rawg           → da RAWG (mais adicionados às bibliotecas)
 * pnpm catalog:import --source rawg --offset 200 → continua de onde parou
 *
 * Importação em massa (IGDB), pensada para rodar em várias execuções (ex.: workflow "Catálogo"):
 * pnpm catalog:import --all --offset 300 --download-top 1000 --skip-details --max-minutes 330
 *   --all             → até o fim da lista do IGDB (em vez de --limit)
 *   --download-top N  → baixa as imagens só dos N primeiros do ranking; os demais guardam o link do CDN
 *                       do IGDB (`pnpm catalog:sync --limit N` baixa mais depois)
 *   --skip-details    → deixa sinopse/Steam/tempo médio para `pnpm catalog:enrich --batch N`
 *   --max-minutes M   → para ao passar desse tempo e mostra o --offset para continuar
 *
 * O ranking é por número de avaliações no IGDB (muda pouco entre execuções); jogos já importados são
 * pulados, então errar o offset para menos só custa tempo.
 *
 * IGDB: IGDB_CLIENT_ID e IGDB_CLIENT_SECRET. RAWG: RAWG_API_KEY.
 * Os jogos vão para o banco de DATABASE_URL e as imagens para o armazenamento configurado
 * (Vercel Blob se houver BLOB_READ_WRITE_TOKEN). Idempotente: jogos já importados são pulados
 * e os que já existem no catálogo só ganham o vínculo com a fonte.
 */
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

type Status = 'created' | 'linked' | 'exists';
const LABEL: Record<Status, string> = {
  created: '✓ importado',
  linked: '↔ já no catálogo (vinculado)',
  exists: '· já importado',
};

async function main() {
  const source = arg('source') ?? 'igdb';
  const all = process.argv.includes('--all');
  const limit = all ? Infinity : Number(arg('limit') ?? 200);
  const offset = Number(arg('offset') ?? 0);
  const downloadTop = arg('download-top') === undefined ? Infinity : Number(arg('download-top'));
  const skipDetails = process.argv.includes('--skip-details');
  const maxMinutes = arg('max-minutes') === undefined ? undefined : Number(arg('max-minutes'));
  const isCount = (n: number, min: number) => n === Infinity || (Number.isInteger(n) && n >= min);
  if (
    !['igdb', 'rawg'].includes(source) ||
    !isCount(limit, 1) ||
    !isCount(offset, 0) ||
    !isCount(downloadTop, 0) ||
    (maxMinutes !== undefined && !isCount(maxMinutes, 1)) ||
    (source === 'rawg' && (all || downloadTop !== Infinity || skipDetails))
  ) {
    console.error(
      'Uso: pnpm catalog:import [--source igdb|rawg] [--limit N | --all] [--offset N]\n' +
        '       IGDB: [--download-top N] [--skip-details] [--max-minutes M]',
    );
    process.exit(1);
  }
  const deadline = maxMinutes ? Date.now() + maxMinutes * 60_000 : Infinity;

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const catalog = app.get(CatalogService);
  const igdb = app.get(IgdbProvider);
  const rawg = app.get(RawgProvider);
  const provider = source === 'rawg' ? rawg : igdb;
  if (!provider.isEnabled()) {
    console.error(
      source === 'rawg'
        ? '✗ Defina RAWG_API_KEY (https://rawg.io/apidocs).'
        : '✗ Defina IGDB_CLIENT_ID e IGDB_CLIENT_SECRET (https://api-docs.igdb.com/#account-creation).',
    );
    await app.close();
    process.exit(1);
  }

  const total = all ? 'todos os' : String(limit);
  console.log(`\n📥 Importando ${total} jogos populares de ${provider.name}${offset ? ` (a partir do ${offset + 1}º)` : ''}`);
  if (downloadTop !== Infinity) console.log(`   Imagens baixadas só até o ${downloadTop}º do ranking; depois, link do CDN do IGDB.`);
  if (skipDetails) console.log('   Sinopse/Steam/tempo médio ficam para `pnpm catalog:enrich --batch N`.');
  console.log();
  const count = { created: 0, linked: 0, exists: 0, failed: 0 };
  let done = 0;
  const report = (title: string, status: Status | Error) => {
    done++;
    // Posição no ranking da fonte (é o que vai no --offset para continuar).
    const prefix = `[${offset + done}${all ? '' : `/${offset + limit}`}] ${title}`;
    if (status instanceof Error) {
      count.failed++;
      console.log(`  ${prefix} — ✗ ${status.message || status.name}`);
    } else {
      count[status]++;
      console.log(`  ${prefix} — ${LABEL[status]}`);
    }
  };

  if (source === 'rawg') {
    const list = await rawg.popular(limit, offset);
    for (const item of list) {
      try {
        const r = await rawg.fetch(String(item.id));
        if (!r) throw new Error('não encontrado na RAWG');
        report(item.name, (await catalog.importRawg(r)).status);
      } catch (e) {
        report(item.name, e instanceof Error ? e : new Error(String(e)));
      }
    }
  } else {
    // Para por tempo (--max-minutes), pelo fim da lista ou por falha do IGDB: nos três casos mostra
    // de onde continuar.
    let stop: 'end' | 'time' | 'error' = 'end';
    pages: for (let start = offset; start < offset + limit; start += 500) {
      const page = await igdb.popular(Math.min(500, offset + limit - start), start).catch((e) => {
        console.log(`\n✗ IGDB: ${e instanceof Error ? e.message : e}`);
        return null;
      });
      if (!page) {
        stop = 'error';
        break;
      }
      if (!page.length) break;
      for (const ext of page) {
        if (Date.now() > deadline) {
          stop = 'time';
          break pages;
        }
        const rank = offset + done; // posição (a partir de 0) deste jogo no ranking
        try {
          const media = rank < downloadTop;
          report(ext.title, (await catalog.importExternal(ext, null, { media, details: !skipDetails })).status);
        } catch (e) {
          report(ext.title, e instanceof Error ? e : new Error(String(e)));
        }
      }
      if (page.length < Math.min(500, offset + limit - start)) break; // última página
    }
    if (stop !== 'end') console.log(`\n⏭  ${stop === 'time' ? 'Tempo esgotado' : 'Interrompido'}. Para continuar: --offset ${offset + done}`);
    else if (all) console.log('\n🏁 Fim da lista do IGDB.');
    if (stop === 'error') process.exitCode = 1;
  }

  console.log(
    `\n✅ ${count.created} importados · ${count.linked} vinculados a jogos do catálogo · ` +
      `${count.exists} já existiam · ${count.failed} falhas`,
  );
  if (count.created) {
    console.log(
      downloadTop === Infinity
        ? 'ℹ️  Rode `pnpm catalog:sync` se algum jogo novo ficou sem capa ou banner.'
        : 'ℹ️  Imagens dos próximos mais populares: `pnpm catalog:sync --limit N`.',
    );
    if (skipDetails) console.log('ℹ️  Sinopses e dados da Steam: `pnpm catalog:enrich --batch N`.');
  }
  await app.close();
  process.exit(process.exitCode ?? (count.failed && !count.created ? 1 : 0));
}

main();
