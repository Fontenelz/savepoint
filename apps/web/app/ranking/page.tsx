import { formatAvg } from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty } from '@/components/bits';
import { GameLink, LinkCover } from '@/components/CoverMorph';
import { cachedRanking } from '@/lib/cached';
import { plural } from '@/lib/format';
import { publicPageMeta } from '@/lib/site';

export const metadata: Metadata = publicPageMeta({
  title: 'Ranking',
  description: 'Os jogos mais bem avaliados do catálogo do Savepoint, pelas avaliações dos jogadores na Steam.',
  path: '/ranking',
});

const thousands = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Página toda em cache (igual para todos): sai pronta da CDN e é refeita de hora em hora. */
export default async function RankingPage() {
  const data = await cachedRanking();
  const items = data?.items ?? [];
  const method = data?.method ?? { source: 'steam' as const, gamesWithoutSteam: 0 };

  return (
    <div className="shell">
      <div className="page-head">
        <h1 className="page-title">Ranking</h1>
        <p>Os jogos mais bem avaliados do catálogo, pelas avaliações dos jogadores na Steam.</p>
        <details className="ranking-method">
          <summary>Como a nota do ranking é calculada</summary>
          <p>
            A nota parte da porcentagem de avaliações positivas na loja da Steam, ajustada pela quantidade de
            avaliações (a mesma fórmula do{' '}
            <a href="https://steamdb.info/blog/steamdb-rating/" target="_blank" rel="noreferrer">
              SteamDB
            </a>
            ):
          </p>
          <p className="ranking-formula">% positivas − (% positivas − 50%) × 2^(−log₁₀(avaliações + 1))</p>
          <p>
            Com poucas avaliações, a nota fica mais perto de 50%: 99% de 2 mil avaliações não passa à frente de 98% de
            959 mil. Com muitas, fica praticamente igual à porcentagem da loja.
          </p>
          {method.gamesWithoutSteam > 0 && (
            <p>
              {plural(method.gamesWithoutSteam, 'jogo do catálogo não tem', 'jogos do catálogo não têm')} avaliações
              na Steam (como os exclusivos de console) e {method.gamesWithoutSteam === 1 ? 'fica' : 'ficam'} fora do
              ranking.
            </p>
          )}
        </details>
      </div>

      <div className="section">
        {items.length === 0 ? (
          <Empty title="Ranking indisponível">
            {data ? 'Nenhum jogo do catálogo tem avaliações da Steam ainda.' : 'Não foi possível carregar o ranking agora. Tente de novo em instantes.'}
          </Empty>
        ) : (
          <ol className="ranking">
            {items.map((r) => (
              <li key={r.game.id} className="ranking-row">
                <span className="ranking-pos">{r.position}</span>
                <GameLink game={r.game} className="ranking-cover" tabIndex={-1} aria-hidden>
                  <LinkCover game={r.game} />
                </GameLink>
                <div className="ranking-info">
                  <Link href={`/games/${r.game.slug}`} className="ranking-title">
                    {r.game.title}
                    {r.game.releaseYear ? <small>{r.game.releaseYear}</small> : null}
                  </Link>
                  <div className="ranking-sources">
                    <span title="Avaliações positivas na loja da Steam">
                      <b>Steam</b> {r.steam.score}% · {thousands.format(r.steam.reviews)} avaliações
                    </span>
                    {r.community && (
                      <span title="Média das notas dadas aqui no Savepoint (não entra no ranking)">
                        <b>Comunidade</b> {formatAvg(r.community.avg)}★ · {plural(r.community.count, 'nota', 'notas')}
                      </span>
                    )}
                  </div>
                </div>
                <span className="ranking-score">
                  <span className="sr-only">Nota do ranking: </span>
                  {percent.format(r.score * 100)}%
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
