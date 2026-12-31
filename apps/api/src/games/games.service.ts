import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  PLAY_STATUSES,
  slugify,
  type CatalogMeta,
  type CreateGameInput,
  type GameDetail,
  type GameViewerPart,
  type GameQuery,
  type GameSummary,
  type HomeData,
  type Paginated,
  type ListSummary,
  type PlayStatus,
  type RankingData,
  type ReviewView,
} from '@savepoint/shared';
import {
  gameSummarySelect,
  listSummarySelect,
  checkpointSelect,
  hasReview,
  reviewSelect,
  paged,
  paginate,
  toGameSummary,
  toListSummaries,
  toCheckpointView,
  toReviewViews,
  inOrder,
  toUserGameState,
  userGameStateSelect,
  userSummarySelect,
} from '../core/mappers';
import { genresSuggestEndless } from '../catalog/endless-hint';
import { JourneyService } from '../core/journey.service';
import { PrismaService } from '../core/prisma.service';

/** Top "em alta" da home (ver trendingIds). 12 = Top 10 + mural de capas. */
const TRENDING_DAYS = 21;
const TRENDING_SIZE = 12;

/** Ranking geral (ver ranking()): tamanho máximo da lista. */
const RANKING_SIZE = 100;

// 48 fecha linhas inteiras com 8, 6, 4, 3 e 2 colunas (grade `auto-fill` do catálogo).
const PAGE_SIZE = 48;

@Injectable()
export class GamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly journey: JourneyService,
  ) {}

  async list(query: GameQuery): Promise<Paginated<GameSummary>> {
    const where: Prisma.GameWhereInput = {
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' } } : {}),
      ...(query.genre ? { genres: { some: { slug: query.genre } } } : {}),
      ...(query.platform ? { platforms: { some: { slug: query.platform } } } : {}),
      ...(query.year ? { releaseYear: query.year } : {}),
    };

    const orderBy: Prisma.GameOrderByWithRelationInput[] = {
      popular: [{ playerCount: 'desc' as const }, { title: 'asc' as const }],
      rating: [{ ratingAvg: { sort: 'desc' as const, nulls: 'last' as const } }, { ratingCount: 'desc' as const }],
      recent: [{ releaseYear: { sort: 'desc' as const, nulls: 'last' as const } }, { title: 'asc' as const }],
      title: [{ title: 'asc' as const }],
    }[query.sort];

    const [rows, total] = await Promise.all([
      this.prisma.game.findMany({ where, orderBy, select: gameSummarySelect, ...paginate(query.page, PAGE_SIZE) }),
      this.prisma.game.count({ where }),
    ]);
    return paged(rows.map(toGameSummary), total, query.page, PAGE_SIZE);
  }

  async meta(): Promise<CatalogMeta> {
    const [genres, platforms] = await Promise.all([
      this.prisma.genre.findMany({ orderBy: { name: 'asc' }, select: { id: true, slug: true, name: true } }),
      this.prisma.platform.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { id: true, slug: true, name: true, short: true },
      }),
    ]);
    return { genres, platforms };
  }

  /**
   * Parte pessoal da página do jogo: as mesmas consultas de `detail` que dependem de quem vê,
   * mais as reviews que a pessoa curtiu. Leve, para o site guardar o resto em cache.
   */
  async viewerPart(slug: string, viewerId: string): Promise<GameViewerPart> {
    const game = await this.prisma.game.findUnique({ where: { slug }, select: { id: true } });
    if (!game) throw new NotFoundException('Jogo não encontrado');
    const [viewer, friends, viewerSave, likes] = await Promise.all([
      this.prisma.userGame.findUnique({
        where: { userId_gameId: { userId: viewerId, gameId: game.id } },
        select: userGameStateSelect,
      }),
      this.prisma.userGame.findMany({
        where: { gameId: game.id, user: { followers: { some: { followerId: viewerId } } } },
        orderBy: { updatedAt: 'desc' },
        take: 18,
        select: { status: true, rating: true, liked: true, user: { select: userSummarySelect } },
      }),
      this.journey.viewerSave(viewerId, game.id),
      this.prisma.reviewLike.findMany({ where: { userId: viewerId, save: { gameId: game.id } }, select: { saveId: true } }),
    ]);
    return {
      viewer: viewer ? toUserGameState(viewer) : null,
      viewerSave,
      friends,
      likedReviewIds: likes.map((l) => l.saveId),
    };
  }

  async detail(slug: string, viewerId?: string): Promise<GameDetail> {
    const game = await this.prisma.game.findUnique({
      where: { slug },
      select: {
        ...gameSummarySelect,
        summary: true,
        publisher: true,
        avgHours: true,
        endlessHint: true,
        backdropUrl: true,
        bannerClip: { select: { src: true, start: true, end: true, letterbox: true } },
        steamAppId: true,
        source: true,
        ratingCount: true,
        playerCount: true,
        likeCount: true,
        genres: { select: { id: true, slug: true, name: true }, orderBy: { name: 'asc' } },
        platforms: {
          select: { id: true, slug: true, name: true, short: true },
          orderBy: { sortOrder: 'asc' },
        },
        createdBy: { select: userSummarySelect },
      },
    });
    if (!game) throw new NotFoundException('Jogo não encontrado');

    const [ratingGroups, statusGroups, hours, listCount, logCount, reviews, lists, viewer, friends, similar, viewerSave] =
      await Promise.all([
        this.prisma.userGame.groupBy({
          by: ['rating'],
          where: { gameId: game.id, rating: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.userGame.groupBy({
          by: ['status'],
          where: { gameId: game.id, status: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.userGame.aggregate({
          where: { gameId: game.id, status: { in: ['COMPLETED', 'MASTERED'] }, hoursPlayed: { not: null } },
          _avg: { hoursPlayed: true },
        }),
        this.prisma.listItem.count({ where: { gameId: game.id } }),
        this.prisma.logEntry.count({ where: { gameId: game.id, isPublic: true } }),
        this.gameReviews(game.id, viewerId),
        this.prisma.gameList.findMany({
          where: { items: { some: { gameId: game.id } } },
          orderBy: { updatedAt: 'desc' },
          take: 3,
          select: listSummarySelect,
        }),
        viewerId
          ? this.prisma.userGame.findUnique({
              where: { userId_gameId: { userId: viewerId, gameId: game.id } },
              select: userGameStateSelect,
            })
          : null,
        viewerId
          ? this.prisma.userGame.findMany({
              where: { gameId: game.id, user: { followers: { some: { followerId: viewerId } } } },
              orderBy: { updatedAt: 'desc' },
              take: 18,
              select: { status: true, rating: true, liked: true, user: { select: userSummarySelect } },
            })
          : [],
        this.similar(
          game.id,
          game.genres.map((g) => g.id),
          game.platforms.map((p) => p.id),
        ),
        viewerId ? this.journey.viewerSave(viewerId, game.id) : null,
      ]);

    const histogram = Array.from({ length: 10 }, () => 0);
    for (const g of ratingGroups) if (g.rating) histogram[g.rating - 1] = g._count._all;

    const statusCounts = Object.fromEntries(PLAY_STATUSES.map((s) => [s, 0])) as Record<PlayStatus, number>;
    for (const g of statusGroups) if (g.status) statusCounts[g.status] = g._count._all;

    // Reviews populares e recentes podem se repetir; mostra cada uma uma vez só.
    const popularIds = new Set(reviews.popular.map((p) => p.id));

    return {
      ...toGameSummary({ ...game, genres: game.genres.slice(0, 1) }),
      summary: game.summary,
      publisher: game.publisher,
      avgHours: game.avgHours,
      endlessHint: game.endlessHint,
      backdropUrl: game.backdropUrl,
      bannerClip: game.bannerClip,
      steamAppId: game.steamAppId,
      source: game.source,
      genres: game.genres,
      platformList: game.platforms,
      createdBy: game.createdBy,
      stats: {
        ratingAvg: game.ratingAvg,
        ratingCount: game.ratingCount,
        histogram,
        statusCounts,
        playerCount: game.playerCount,
        likeCount: game.likeCount,
        listCount,
        logCount,
        communityHours: hours._avg.hoursPlayed,
      },
      viewer: viewer ? toUserGameState(viewer) : null,
      viewerSave,
      popularReviews: reviews.popular,
      recentReviews: reviews.recent.filter((r) => !popularIds.has(r.id)),
      lists: await toListSummaries(this.prisma, lists),
      friends,
      similar,
    };
  }

  /**
   * Reviews da página do jogo, uma por pessoa (ninguém ocupa a seção sozinho): a mais curtida dela
   * (populares) e a mais recente dela (recentes).
   * Em SQL com DISTINCT ON: o `distinct` do Prisma busca TODAS as reviews do jogo e deduplica em
   * memória, e o orderBy por `likes._count` agrega a tabela inteira de curtidas.
   */
  private async gameReviews(gameId: string, viewerId?: string) {
    const [popular, recent] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM (
          SELECT DISTINCT ON (s."userId") s."id", s."reviewedAt",
                 (SELECT COUNT(*) FROM "ReviewLike" l WHERE l."saveId" = s."id") AS likes
          FROM "Save" s
          WHERE s."gameId" = ${gameId} AND s."review" IS NOT NULL
          ORDER BY s."userId", likes DESC, s."reviewedAt" DESC
        ) t
        ORDER BY likes DESC, "reviewedAt" DESC
        LIMIT 4
      `,
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM (
          SELECT DISTINCT ON (s."userId") s."id", s."reviewedAt"
          FROM "Save" s
          WHERE s."gameId" = ${gameId} AND s."review" IS NOT NULL
          ORDER BY s."userId", s."reviewedAt" DESC
        ) t
        ORDER BY "reviewedAt" DESC
        LIMIT 6
      `,
    ]);
    const views = await this.reviewsByIds([...popular, ...recent].map((r) => r.id), viewerId);
    return { popular: inOrder(popular.map((r) => r.id), views), recent: inOrder(recent.map((r) => r.id), views) };
  }

  /** Busca e converte listas por id, na ordem dos ids. */
  private async listsByIds(ids: string[]): Promise<ListSummary[]> {
    if (!ids.length) return [];
    const rows = await this.prisma.gameList.findMany({ where: { id: { in: ids } }, select: listSummarySelect });
    return toListSummaries(this.prisma, inOrder(ids, rows));
  }

  /** Busca e converte reviews por id (ordem livre: quem chama reordena com inOrder). */
  private async reviewsByIds(ids: string[], viewerId?: string): Promise<ReviewView[]> {
    if (!ids.length) return [];
    const rows = await this.prisma.save.findMany({ where: { id: { in: [...new Set(ids)] } }, select: reviewSelect(viewerId) });
    return toReviewViews(this.prisma, rows);
  }

  /**
   * Jogos parecidos: pontua os candidatos que dividem algum gênero (2 pontos por gênero em comum,
   * 1 por plataforma) e desempata pela popularidade. Sem gêneros, não há base para comparar.
   */
  private async similar(gameId: string, genreIds: string[], platformIds: string[]): Promise<GameSummary[]> {
    if (!genreIds.length) return [];
    const candidates = await this.prisma.game.findMany({
      where: { id: { not: gameId }, genres: { some: { id: { in: genreIds } } } },
      orderBy: [{ playerCount: 'desc' }, { ratingCount: 'desc' }],
      take: 80,
      select: { id: true, genres: { select: { id: true } }, platforms: { select: { id: true } } },
    });
    const genres = new Set(genreIds);
    const platforms = new Set(platformIds);
    // `candidates` já vem por popularidade; o sort é estável, então o empate mantém essa ordem.
    const ids = candidates
      .map((c) => ({
        id: c.id,
        score:
          2 * c.genres.filter((g) => genres.has(g.id)).length + c.platforms.filter((p) => platforms.has(p.id)).length,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((c) => c.id);
    if (!ids.length) return [];
    const rows = await this.prisma.game.findMany({ where: { id: { in: ids } }, select: gameSummarySelect });
    const byId = new Map(rows.map((r) => [r.id, toGameSummary(r)]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  async create(input: CreateGameInput, userId: string): Promise<GameSummary> {
    const slug = await this.uniqueSlug(input.title, input.releaseYear ?? null);
    const genres = await this.prisma.genre.findMany({ where: { id: { in: input.genreIds ?? [] } }, select: { slug: true } });

    const game = await this.prisma.game.create({
      data: {
        slug,
        title: input.title,
        releaseYear: input.releaseYear ?? null,
        developer: input.developer ?? null,
        publisher: input.publisher ?? null,
        summary: input.summary ?? null,
        avgHours: input.avgHours ?? null,
        coverUrl: input.coverUrl ?? null,
        source: 'COMMUNITY',
        createdById: userId,
        endlessHint: genresSuggestEndless(genres.map((g) => g.slug)),
        genres: { connect: (input.genreIds ?? []).map((id) => ({ id })) },
        platforms: { connect: (input.platformIds ?? []).map((id) => ({ id })) },
      },
      select: gameSummarySelect,
    });
    return toGameSummary(game);
  }

  /** "celeste" → "celeste-2018" → "celeste-2"... até achar um slug livre. */
  async uniqueSlug(title: string, year: number | null): Promise<string> {
    const base = slugify(title) || 'jogo';
    const candidates = [base, ...(year ? [`${base}-${year}`] : [])];
    for (let i = 2; i < 100; i++) candidates.push(`${base}-${i}`);
    const taken = new Set(
      (await this.prisma.game.findMany({ where: { slug: { in: candidates } }, select: { slug: true } })).map((g) => g.slug),
    );
    return candidates.find((c) => !taken.has(c)) ?? `${base}-${Date.now()}`;
  }

  async remove(slug: string, userId: string) {
    const game = await this.prisma.game.findUnique({ where: { slug }, select: { id: true, createdById: true, playerCount: true } });
    if (!game) throw new NotFoundException('Jogo não encontrado');
    if (game.createdById !== userId) throw new ForbiddenException('Só quem cadastrou pode remover');
    if (game.playerCount > 1) throw new ForbiddenException('Outras pessoas já registraram este jogo');
    await this.prisma.game.delete({ where: { id: game.id } });
  }

  async home(viewerId?: string): Promise<HomeData> {
    const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * TRENDING_DAYS);

    const [ids, recentIds, popularIds, listIds, friends, games, users, logs] = await Promise.all([
      this.trendingIds(since),
      this.prisma.save.findMany({
        where: { ...hasReview, spoiler: false },
        orderBy: { reviewedAt: 'desc' },
        take: 6,
        select: { id: true },
      }),
      // Mais curtidas da janela: conta as curtidas só das reviews da janela (índice por saveId), em vez
      // do orderBy por `likes._count`, que agrega a tabela inteira de curtidas.
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT s."id" FROM "Save" s
        WHERE s."review" IS NOT NULL AND s."reviewedAt" >= ${since}
        ORDER BY (SELECT COUNT(*) FROM "ReviewLike" l WHERE l."saveId" = s."id") DESC, s."reviewedAt" DESC
        LIMIT 6
      `,
      // Listas com mais itens: conta só os itens de cada lista (índice por listId), em vez do orderBy por
      // `items._count`, que agrega a tabela inteira de itens.
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT gl."id" FROM "GameList" gl
        ORDER BY (SELECT COUNT(*) FROM "ListItem" i WHERE i."listId" = gl."id") DESC, gl."updatedAt" DESC
        LIMIT 4
      `,
      viewerId
        ? this.prisma.logEntry.findMany({
            where: { isPublic: true, user: { followers: { some: { followerId: viewerId } } } },
            orderBy: [{ playedOn: 'desc' }, { createdAt: 'desc' }],
            take: 30, // o front remove jogos repetidos e mostra 6
            select: checkpointSelect,
          })
        : [],
      this.prisma.game.count(),
      this.prisma.user.count(),
      this.prisma.logEntry.count(),
    ]);

    const trendingRows = await this.prisma.game.findMany({ where: { id: { in: ids } }, select: gameSummarySelect });
    let trending = ids.map((id) => trendingRows.find((g) => g.id === id)!).filter(Boolean);
    if (trending.length < TRENDING_SIZE) {
      const filler = await this.prisma.game.findMany({
        where: { id: { notIn: ids } },
        orderBy: [{ playerCount: 'desc' }, { title: 'asc' }], // desempate fixo: a ordem não muda entre visitas
        take: TRENDING_SIZE - trending.length,
        select: gameSummarySelect,
      });
      trending = [...trending, ...filler];
    }

    const reviews = await this.reviewsByIds([...popularIds, ...recentIds].map((r) => r.id), viewerId);
    const popularReviews = inOrder(popularIds.map((r) => r.id), reviews);
    const popularSet = new Set(popularReviews.map((r) => r.id));
    return {
      trending: trending.map(toGameSummary),
      popularReviews,
      recentReviews: inOrder(recentIds.map((r) => r.id), reviews).filter((r) => !popularSet.has(r.id)),
      lists: await this.listsByIds(listIds.map((l) => l.id)),
      friends: friends.map(toCheckpointView),
      totals: { games, users, logs },
    };
  }

  /**
   * Ranking geral pelas avaliações da loja da Steam (enquanto o site não tem notas suficientes da
   * comunidade). Entra todo jogo com avaliações da Steam.
   *
   * Nota = fórmula do SteamDB (https://steamdb.info/blog/steamdb-rating/):
   *   % positivas − (% positivas − 50%) × 2^(−log10(avaliações + 1))
   * Puxa para 50% quem tem poucas avaliações (99% de 2 mil não passa 98% de 959 mil) e quase não
   * mexe em quem tem muitas. Usa o % já arredondado que guardamos (steamScore), então pode diferir
   * um pouco do SteamDB.
   * A nota da comunidade vai junto só como informação; não entra na ordem.
   * Desempate: mais avaliações na Steam, depois título.
   */
  async ranking(): Promise<RankingData> {
    const [rows, [{ without }]] = await Promise.all([
      this.prisma.$queryRaw<
        { id: string; score: number; steamScore: number; steamReviews: number; avg: number | null; count: number }[]
      >`
        SELECT g."id", g."steamScore" AS "steamScore", g."steamReviewCount" AS "steamReviews",
               g."ratingAvg"::float8 AS avg, g."ratingCount" AS count,
               (g."steamScore" / 100.0) - (g."steamScore" / 100.0 - 0.5) * POWER(2, -LOG(g."steamReviewCount" + 1))
                 AS score
        FROM "Game" g
        WHERE g."steamScore" IS NOT NULL AND g."steamReviewCount" > 0
        ORDER BY score DESC, g."steamReviewCount" DESC, g."title" ASC
        LIMIT ${RANKING_SIZE}
      `,
      this.prisma.$queryRaw<{ without: number }[]>`
        SELECT COUNT(*)::int AS without FROM "Game" WHERE "steamScore" IS NULL OR COALESCE("steamReviewCount", 0) = 0
      `,
    ]);
    const games = await this.prisma.game.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: gameSummarySelect });
    const byId = new Map(games.map((g) => [g.id, toGameSummary(g)]));
    return {
      items: rows.flatMap((r, i) => {
        const game = byId.get(r.id);
        if (!game) return [];
        return [
          {
            position: i + 1,
            game,
            score: Number(r.score),
            steam: { score: Number(r.steamScore), reviews: Number(r.steamReviews) },
            community: r.count > 0 && r.avg != null ? { avg: Number(r.avg), count: Number(r.count) } : null,
          },
        ];
      }),
      method: { source: 'steam', gamesWithoutSteam: Number(without) },
    };
  }

  /**
   * "Em alta": jogos registrados no diário nos últimos TRENDING_DAYS dias, ordenados pelo número de
   * **pessoas** que os registraram — vários registros da mesma pessoa contam uma vez.
   * Desempate fixo (a ordem não muda entre visitas): jogado mais recentemente, playerCount, título.
   */
  private async trendingIds(since: Date): Promise<string[]> {
    // Agrega o diário antes de juntar com Game, e conta pessoas deduplicando (jogo, pessoa) com
    // GROUP BY em vez de COUNT(DISTINCT): o COUNT(DISTINCT) exige ordenar todos os checkpoints da
    // janela por (jogo, pessoa), e essa ordenação transbordava para o disco. Mesmo resultado.
    // Não criar índice começando por playedOn para isto: o feed de amigos passa a usá-lo para o
    // ORDER BY playedOn e fica ~5x mais lento (medido).
    const rows = await this.prisma.$queryRaw<{ gameId: string }[]>`
      SELECT t."gameId"
      FROM (
        SELECT x."gameId", COUNT(*) AS people, MAX(x.last) AS last
        FROM (
          SELECT l."gameId", l."userId", MAX(l."playedOn") AS last
          FROM "LogEntry" l
          WHERE l."playedOn" >= ${since}
          GROUP BY l."gameId", l."userId"
        ) x
        GROUP BY x."gameId"
      ) t
      JOIN "Game" g ON g."id" = t."gameId"
      ORDER BY t.people DESC, t.last DESC, g."playerCount" DESC, g."title" ASC
      LIMIT ${TRENDING_SIZE}
    `;
    return rows.map((r) => r.gameId);
  }

  async searchLite(q: string): Promise<GameSummary[]> {
    const rows = await this.prisma.game.findMany({
      where: { title: { contains: q, mode: 'insensitive' } },
      orderBy: [{ playerCount: 'desc' }, { title: 'asc' }],
      take: 10,
      select: gameSummarySelect,
    });
    return rows.map(toGameSummary);
  }
}
