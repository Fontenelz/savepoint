import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { CatalogDetailsService, type DetailsResult } from './details.service';

/**
 * Junta gêneros duplicados (inglês × português) e completa os jogos importados (IGDB/RAWG):
 * app id da Steam e tempo médio para zerar (IGDB, se configurado) e sinopse em português
 * (loja da Steam → Wikipedia).
 * Só preenche o que está vazio; pode rodar quantas vezes quiser.
 *
 * pnpm catalog:enrich                    → todos os importados + avaliações da Steam que faltam
 * pnpm catalog:enrich --refresh-scores   → atualiza as avaliações da Steam de todos os jogos
 * pnpm catalog:enrich --batch 2000       → catálogo grande: os próximos 2000 da fila (jogos ainda não
 *                                          completados, mais populares primeiro), em lotes de 200;
 *                                          rode de novo para continuar
 * --max-minutes 300                      → para (entre lotes) ao passar desse tempo
 */
const LOT = 200;

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? Number(process.argv[i + 1]) : undefined;
};

async function main() {
  const batch = arg('batch');
  const maxMinutes = arg('max-minutes');
  if ([batch, maxMinutes].some((v) => v !== undefined && (!Number.isInteger(v) || v < 1))) {
    console.error('Uso: pnpm catalog:enrich [--refresh-scores] [--batch N] [--max-minutes M]');
    process.exit(1);
  }
  const deadline = maxMinutes ? Date.now() + maxMinutes * 60_000 : Infinity;

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const details = app.get(CatalogDetailsService);
  const genres = await details.normalizeGenres();
  if (genres.merged.length || genres.removed.length) {
    console.log('\n🏷  Gêneros');
    for (const m of genres.merged) console.log(`  ↪ ${m}`);
    if (genres.removed.length) console.log(`  ✗ removidos (não são gênero): ${genres.removed.join(', ')}`);
  }
  const platforms = await details.normalizePlatforms();
  if (platforms.length) {
    console.log('\n🕹  Plataformas');
    for (const m of platforms) console.log(`  ↪ ${m}`);
  }

  const marksOf = (r: DetailsResult) =>
    [
      r.summary === 'steam' ? '📝 sinopse (Steam)' : r.summary === 'wikipedia' ? '📝 sinopse (Wikipedia)' : null,
      r.avgHours ? '⏱ tempo médio' : null,
      r.steamAppId ? '🎮 id Steam' : null,
    ].filter(Boolean);

  console.log(`\n🧩 Completando dados do catálogo (IGDB/RAWG → Steam → Wikipedia)${batch ? ` — até ${batch} da fila` : ''}\n`);
  const results: DetailsResult[] = [];
  const scores = { filled: 0, total: 0 };
  const refresh = process.argv.includes('--refresh-scores');

  if (batch) {
    // Fila: cada lote sai dela ao ser processado, então rodar de novo continua de onde parou.
    while (results.length < batch && Date.now() < deadline) {
      const lot = await details.enrich({ pending: Math.min(LOT, batch - results.length) });
      if (!lot.length) break;
      for (const r of lot) {
        results.push(r);
        console.log(`  [${results.length}] ${r.title} — ${marksOf(r).join('  ') || '· nada novo'}`);
      }
      // Avaliações da Steam só do lote: os jogos que nunca têm avaliação não voltam a cada rodada.
      const s = await details.fillSteamScores({ gameIds: lot.map((r) => r.id) });
      scores.filled += s.filled;
      scores.total += s.total;
    }
  } else {
    results.push(
      ...(await details.enrich({
        onProgress: (r, i, total) =>
          console.log(`  [${String(i + 1).padStart(String(total).length)}/${total}] ${r.title} — ${marksOf(r).join('  ') || '· nada novo'}`),
      })),
    );
  }

  const count = (fn: (r: DetailsResult) => boolean) => results.filter(fn).length;
  console.log(
    `\n✅ ${results.length} jogos · ${count((r) => r.summary !== null)} sinopses em português ` +
      `(${count((r) => r.summary === 'steam')} da Steam, ${count((r) => r.summary === 'wikipedia')} da Wikipedia) · ` +
      `${count((r) => r.avgHours)} tempos médios · ${count((r) => r.steamAppId)} ids da Steam`,
  );

  if (batch) {
    const left = await details.pendingCount();
    console.log(`✅ ${scores.filled} de ${scores.total} jogos do lote com avaliações da Steam`);
    console.log(left ? `⏭  Ainda na fila: ${left} jogos. Rode de novo para continuar.` : '🏁 Fila vazia: catálogo completo.');
  } else {
    // Depois do enrich: ele pode ter acabado de descobrir novos ids da Steam.
    console.log(`\n👍 Avaliações da Steam (base da nota sugerida)${refresh ? ' [todas]' : ''}\n`);
    const s = await details.fillSteamScores({
      refresh,
      onProgress: (title, score, i, total) =>
        console.log(`  [${String(i + 1).padStart(String(total).length)}/${total}] ${title} — ${score != null ? `${score}% positivas` : '· sem avaliações'}`),
    });
    console.log(`\n✅ ${s.filled} de ${s.total} jogos com avaliações da Steam`);
  }
  await app.close();
  process.exit(0);
}

main();
