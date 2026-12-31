import {
  PLAY_STATUS_LABEL,
  canRate,
  formatAvg,
  formatHours,
  type CatalogSource,
  type GameDetail,
  type GameViewerPart,
  type ListSummary,
  type ReviewView,
} from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense, cache } from 'react';
import { Avatar, Histogram, ListCard, Poster, SectionHead, ShelfBar, Stars } from '@/components/bits';
import { GameActions, OpenLogButton } from '@/components/GameActions';
import { BannerVideo } from '@/components/BannerVideo';
import { FallbackImg } from '@/components/FallbackImg';
import { CoverCard } from '@/components/CoverCard';
import { GameCover } from '@/components/GameCover';
import { GameTopBar } from '@/components/GameTopBar';
import { Icon, STATUS_COLOR } from '@/components/Icon';
import { Review } from '@/components/Review';
import { Slider } from '@/components/Slider';
import { api } from '@/lib/api';
import { BANNER_VIDEOS } from '@/lib/banner-videos';
import { cachedGame } from '@/lib/cached';
import { plural } from '@/lib/format';
import { tokenUsername, viewerWith } from '@/lib/session';
import { toUserSummary } from '@/lib/user';
import { Skel } from '@/components/Skeleton';
import { SITE_URL, metaDescription, publicPageMeta } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    // Mesmo cache da página: não faz outra requisição.
    const g = await cachedGame(slug);
    if (!g) return { title: 'Jogo' };
    return publicPageMeta({
      title: `${g.title}${g.releaseYear ? ` (${g.releaseYear})` : ''}`,
      description: metaDescription(g.summary, `${g.title} no Savepoint: notas da comunidade, reviews e quem está jogando.`),
      path: `/games/${g.slug}`,
      image: { url: `/games/${g.slug}/og`, alt: g.title },
    });
  } catch {
    return { title: 'Jogo' };
  }
}

/**
 * Dados estruturados (schema.org/VideoGame) para o Google. Nota de 1–10 vira escala de 5 estrelas,
 * como no site. `<` é escapado: a sinopse pode ter sido escrita por um usuário.
 */
function gameJsonLd(game: GameDetail) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: game.title,
    url: `${SITE_URL}/games/${game.slug}`,
    ...(game.summary ? { description: metaDescription(game.summary, '') } : {}),
    ...(game.coverUrl ? { image: game.coverUrl.startsWith('/') ? `${SITE_URL}${game.coverUrl}` : game.coverUrl } : {}),
    ...(game.releaseYear ? { datePublished: String(game.releaseYear) } : {}),
    ...(game.developer ? { author: { '@type': 'Organization', name: game.developer } } : {}),
    ...(game.publisher ? { publisher: { '@type': 'Organization', name: game.publisher } } : {}),
    ...(game.genres.length ? { genre: game.genres.map((g) => g.name) } : {}),
    ...(game.platformList.length ? { gamePlatform: game.platformList.map((p) => p.name) } : {}),
    ...(game.stats.ratingAvg != null && game.stats.ratingCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Math.round((game.stats.ratingAvg / 2) * 10) / 10,
            bestRating: 5,
            worstRating: 0.5,
            ratingCount: game.stats.ratingCount,
          },
        }
      : {}),
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

const SOURCE_LABEL: Record<CatalogSource, string> = {
  LOCAL: 'catálogo curado',
  COMMUNITY: 'cadastrado pela comunidade',
  IGDB: 'importado do IGDB',
  STEAM: 'importado da Steam',
  RAWG: 'importado da RAWG',
};

/**
 * O que é de quem está logado: estante, save, amigos, reviews curtidas e listas (para "Adicionar a
 * uma lista"). Tudo em paralelo e uma vez por requisição, dividido entre as partes da página.
 */
const getPersonal = cache(async (slug: string) => {
  const hasToken = Boolean(await tokenUsername());
  const [[viewer, myLists], part] = await Promise.all([
    viewerWith((u) => api<ListSummary[]>(`/users/${encodeURIComponent(u)}/lists`), [] as ListSummary[]),
    hasToken ? api<GameViewerPart>(`/games/${encodeURIComponent(slug)}/me`).catch(() => null) : null,
  ]);
  // Para os componentes cliente vai só o resumo público (sem e-mail).
  return { viewer, me: toUserSummary(viewer), myLists, part: viewer ? part : null };
});

/**
 * Página do jogo com Cache Components: a parte pública vem do cache (igual para todos, sem
 * esperar a API); as partes de quem está logado entram por streaming, cada uma no seu <Suspense>.
 */
export default async function GamePage({ params }: Props) {
  const { slug } = await params;
  const game = await cachedGame(slug);
  if (!game) notFound();
  const { stats } = game;
  // Só com banner: o vídeo entra por cima da imagem, que continua valendo se ele falhar.
  const clip = game.backdropUrl ? BANNER_VIDEOS[game.slug] : undefined;
  // "Jogaram" = na estante, menos quem só quer jogar (inclui quem veio da Steam só com horas).
  const played = Math.max(0, stats.playerCount - stats.statusCounts.BACKLOG);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: gameJsonLd(game) }} />
      <GameTopBar />
      <div className={`backdrop ${game.backdropUrl ? 'has-art' : ''}`}>
        <div className="backdrop-layers" aria-hidden>
          {game.backdropUrl ? (
            // Banner fora do ar: mesmo fundo de quando não há banner (capa desfocada).
            <FallbackImg
              className="backdrop-img"
              src={game.backdropUrl}
              alt=""
              fallback={
                <div className="backdrop-art">
                  <GameCover game={game} />
                </div>
              }
            />
          ) : (
            <div className="backdrop-art">
              <GameCover game={game} />
            </div>
          )}
          <div className="backdrop-pattern" />
        </div>
        {clip && <BannerVideo {...clip} />}
      </div>

      <div className="shell game-layout">
        <aside className="game-cover" aria-label="Ficha do jogo">
          <div className="game-cover-art">
            <CoverCard
              game={game}
              back={{
                developer: game.developer,
                summary: game.summary,
                genres: game.genres.map((g) => g.name),
                platforms: game.platformList.map((p) => p.short),
                avgHours: game.avgHours ? `~${formatHours(game.avgHours)}` : null,
                rating: stats.ratingAvg != null ? formatAvg(stats.ratingAvg) : null,
                ratingCount: stats.ratingCount,
                played,
                completed: stats.statusCounts.COMPLETED + stats.statusCounts.MASTERED,
                likes: stats.likeCount,
                lists: stats.listCount,
              }}
            />
          </div>

          <dl className="facts">
            {game.genres.length > 0 && (
              <>
                <dt>Gêneros</dt>
                <dd className="chips">
                  {game.genres.map((g) => (
                    <Link key={g.id} className="chip" href={`/games?genre=${g.slug}`}>
                      {g.name}
                    </Link>
                  ))}
                </dd>
              </>
            )}
            {game.platformList.length > 0 && (
              <>
                <dt>Plataformas</dt>
                <dd className="chips">
                  {game.platformList.map((p) => (
                    <Link key={p.id} className="chip" href={`/games?platform=${p.slug}`}>
                      {p.short}
                    </Link>
                  ))}
                </dd>
              </>
            )}
            {(game.avgHours || stats.communityHours) && (
              <>
                <dt>Para zerar</dt>
                <dd>
                  {game.avgHours ? <span className="mono">~{formatHours(game.avgHours)}</span> : null}
                  {stats.communityHours ? (
                    <span className="muted">
                      {game.avgHours ? ' · ' : ''}comunidade: <span className="mono">{formatHours(stats.communityHours)}</span>
                    </span>
                  ) : null}
                </dd>
              </>
            )}
            {game.publisher && game.publisher !== game.developer && (
              <>
                <dt>Publicadora</dt>
                <dd>{game.publisher}</dd>
              </>
            )}
            {game.steamAppId && (
              <>
                <dt>Loja</dt>
                <dd>
                  <a
                    className="ext-link"
                    href={`https://store.steampowered.com/app/${game.steamAppId}/`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Ver na Steam <Icon name="external" size={12} />
                  </a>
                </dd>
              </>
            )}
          </dl>
        </aside>

        <section className="game-main">
          <h1 className="game-title">{game.title}</h1>
          <div className="game-sub">
            {game.releaseYear && (
              <Link href={`/games?year=${game.releaseYear}`} className="mono">
                {game.releaseYear}
              </Link>
            )}
            {game.developer && (
              <span>
                por <strong style={{ color: 'var(--text)' }}>{game.developer}</strong>
              </span>
            )}
          </div>

          <div className="game-hud">
            <div className="game-hud-rating" title={`${stats.ratingCount} ${stats.ratingCount === 1 ? 'nota' : 'notas'}`}>
              <b>
                <Icon name="star" size={15} fill /> {formatAvg(stats.ratingAvg)}
              </b>
              <span>Nota média</span>
            </div>
            <div>
              <b>{played}</b>
              <span>Jogaram</span>
            </div>
            <div>
              <b>{stats.statusCounts.PLAYING}</b>
              <span>Jogando</span>
            </div>
            <div>
              <b>{stats.statusCounts.BACKLOG}</b>
              <span>Querem jogar</span>
            </div>
          </div>

          {game.summary && <p className="game-summary">{game.summary}</p>}

          <Suspense fallback={null}>
            <GameFriends slug={game.slug} />
          </Suspense>

          {/* Enquanto as suas curtidas chegam, as reviews aparecem na versão pública (sem piscar). */}
          <Suspense fallback={<GameReviews game={game} personal={null} />}>
            <PersonalReviews game={game} />
          </Suspense>

          {game.lists.length > 0 && (
            <section className="section">
              <SectionHead title="Aparece nas listas" />
              <div className="grid-lists">
                {game.lists.map((l) => (
                  <ListCard key={l.id} list={l} />
                ))}
              </div>
            </section>
          )}

          {game.similar.length > 0 && (
            <section className="section">
              <SectionHead title="Jogos parecidos" />
              <Slider label="Jogos parecidos">
                {game.similar.map((g) => (
                  <Poster key={g.id} game={g} />
                ))}
              </Slider>
            </section>
          )}

          <p className="source-note">
            Fonte: {SOURCE_LABEL[game.source]}
            {game.createdBy && (
              <>
                {' '}por <Link href={`/u/${game.createdBy.username}`}>{game.createdBy.displayName}</Link>
              </>
            )}
            .
          </p>
        </section>

        <aside className="game-side" aria-label="Suas ações e números da comunidade">
          <Suspense fallback={<Skel h={340} r="var(--radius-lg)" className="hide-sm" />}>
            <PersonalActions game={game} />
          </Suspense>

          <div className="panel">
            <h3>
              Avaliações <span className="mono">{plural(stats.ratingCount, 'nota', 'notas')}</span>
            </h3>
            <Histogram histogram={stats.histogram} avg={stats.ratingAvg} count={stats.ratingCount} />
          </div>

          <div className="panel panel-shelf">
            <h3>Estante da comunidade</h3>
            <ShelfBar counts={stats.statusCounts} />
          </div>
        </aside>
      </div>
    </>
  );
}

async function GameFriends({ slug }: { slug: string }) {
  const { part } = await getPersonal(slug);
  if (!part?.friends.length) return null;
  return (
    <section className="section">
      <SectionHead title="Quem você segue" />
      <div className="friends-strip">
        {part.friends.map((f) => (
          <Link key={f.user.id} href={`/u/${f.user.username}`} className="friend" title={f.user.displayName}>
            <Avatar user={f.user} size={40} />
            {f.rating ? (
              <Stars rating={f.rating} className="mono" />
            ) : f.status ? (
              <span style={{ color: STATUS_COLOR[f.status] }}>{PLAY_STATUS_LABEL[f.status]}</span>
            ) : null}
          </Link>
        ))}
      </div>
    </section>
  );
}

async function PersonalReviews({ game }: { game: GameDetail }) {
  return <GameReviews game={game} personal={await getPersonal(game.slug)} />;
}

/** Reviews populares e recentes; com `personal`, marca as que a pessoa curtiu e libera curtir/responder. */
function GameReviews({ game, personal }: { game: GameDetail; personal: Awaited<ReturnType<typeof getPersonal>> | null }) {
  const viewer = personal?.viewer ?? null;
  const me = personal?.me ?? null;
  const liked = new Set(personal?.part?.likedReviewIds ?? []);
  const withLike = (r: ReviewView): ReviewView => (liked.has(r.id) ? { ...r, viewerLiked: true } : r);
  const save = personal?.part?.viewerSave;
  return (
    <>
      <section className="section" id="reviews">
        <SectionHead title="Reviews populares" />
        {game.popularReviews.length === 0 && game.recentReviews.length === 0 ? (
          <div className="empty empty-reviews">
            <Icon name="chat" size={22} />
            <strong>Nenhuma review ainda</strong>
            <p>
              {viewer && canRate(save?.status)
                ? `Conte o que achou de ${game.title} e seja a primeira voz por aqui.`
                : 'As reviews chegam quando alguém zera ou abandona o jogo. Até lá, registre sua jornada.'}
            </p>
            {viewer ? (
              <OpenLogButton>{canRate(save?.status) ? 'Escrever a primeira review' : 'Novo checkpoint'}</OpenLogButton>
            ) : (
              <Link href={`/login?next=/games/${game.slug}`} className="btn btn-sm">
                Entrar para escrever
              </Link>
            )}
          </div>
        ) : (
          game.popularReviews.map((log) => <Review key={log.id} log={withLike(log)} showGame={false} viewer={me} />)
        )}
      </section>

      {game.recentReviews.length > 0 && (
        <section className="section">
          <SectionHead title="Reviews recentes" />
          {game.recentReviews.map((log) => (
            <Review key={log.id} log={withLike(log)} showGame={false} viewer={me} />
          ))}
        </section>
      )}
    </>
  );
}

async function PersonalActions({ game }: { game: GameDetail }) {
  const { viewer, me, myLists, part } = await getPersonal(game.slug);
  return (
    <GameActions
      game={game}
      platforms={game.platformList}
      initial={part?.viewer ?? null}
      initialSave={part?.viewerSave ?? null}
      endlessHint={game.endlessHint}
      loggedIn={Boolean(viewer)}
      viewer={me}
      myLists={myLists.map((l) => ({ id: l.id, title: l.title }))}
    />
  );
}
