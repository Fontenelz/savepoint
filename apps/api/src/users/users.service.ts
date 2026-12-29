import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  FINISHED_STATUSES,
  PLAYED_STATUSES,
  PLAY_STATUSES,
  type LibraryItem,
  type LibraryQuery,
  type ListSummary,
  type CheckpointView,
  type FollowEntry,
  type ReviewView,
  type Paginated,
  type PlayStatus,
  type Profile,
  type QueueData,
  type QueueItem,
  type UpdateProfileInput,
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
  visibleCheckpoints,
  inOrder,
  toUserGameState,
  userGameStateSelect,
  userSummarySelect,
} from '../core/mappers';
import { NotificationsService } from '../core/notifications.service';
import { PrismaService } from '../core/prisma.service';
import { RateLimitService } from '../core/rate-limit.service';
import { BlocksService } from '../core/blocks.service';

/** Tem horas jogadas (ex.: importado da Steam sem status). */
const HAS_HOURS = { hoursPlayed: { gt: 0 } } satisfies Prisma.UserGameWhereInput;
/** Jogado = status de jogado, ou sem status mas com horas. */
const PLAYED_WHERE = {
  OR: [{ status: { in: PLAYED_STATUSES } }, { status: null, ...HAS_HOURS }],
} satisfies Prisma.UserGameWhereInput;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly limits: RateLimitService,
    private readonly blocks: BlocksService,
  ) {}

  private async findId(username: string) {
    const user = await this.prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user.id;
  }

  async profile(username: string, viewerId?: string): Promise<Profile> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: {
        ...userSummarySelect,
        bio: true,
        createdAt: true,
        steamId: true,
        steamName: true,
        // Sem `_count` de followers/following/lists: o Prisma agrega as tabelas inteiras para 1 usuário.
      },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado');

    const yearStart = new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
    const [statusGroups, ratingGroups, hours, reviews, thisYear, favorites, recentLogs, recentReviews, playing, played, follows, followers, following, lists] =
      await Promise.all([
        this.prisma.userGame.groupBy({
          by: ['status'],
          where: { userId: user.id, status: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.userGame.groupBy({
          by: ['rating'],
          where: { userId: user.id, rating: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.userGame.aggregate({ where: { userId: user.id }, _sum: { hoursPlayed: true } }),
        this.prisma.save.count({ where: { userId: user.id, ...hasReview } }),
        this.prisma.logEntry.groupBy({ by: ['gameId'], where: { userId: user.id, playedOn: { gte: yearStart } } }),
        this.prisma.userGame.findMany({
          where: { userId: user.id, favoriteRank: { not: null } },
          orderBy: { favoriteRank: 'asc' },
          select: { game: { select: gameSummarySelect } },
        }),
        this.recentLogs(user.id, viewerId),
        this.prisma.save.findMany({
          where: { userId: user.id, ...hasReview },
          orderBy: { reviewedAt: 'desc' },
          take: 3,
          select: reviewSelect(viewerId),
        }),
        this.prisma.userGame.findMany({
          where: { userId: user.id, status: 'PLAYING' },
          orderBy: { updatedAt: 'desc' },
          take: 18, // carrossel "Jogando agora"
          select: { game: { select: gameSummarySelect } },
        }),
        this.prisma.userGame.findMany({
          where: { userId: user.id, ...PLAYED_WHERE },
          select: {
            game: { select: { genres: { select: { name: true } } } },
            platform: { select: { name: true } },
          },
        }),
        viewerId && viewerId !== user.id
          ? this.prisma.follow.findUnique({
              where: { followerId_followingId: { followerId: viewerId, followingId: user.id } },
            })
          : null,
        this.prisma.follow.count({ where: { followingId: user.id } }),
        this.prisma.follow.count({ where: { followerId: user.id } }),
        this.prisma.gameList.count({ where: { userId: user.id } }),
      ]);

    const statusCounts = Object.fromEntries(PLAY_STATUSES.map((s) => [s, 0])) as Record<PlayStatus, number>;
    for (const g of statusGroups) if (g.status) statusCounts[g.status] = g._count._all;

    const histogram = Array.from({ length: 10 }, () => 0);
    for (const g of ratingGroups) if (g.rating) histogram[g.rating - 1] = g._count._all;

    const tally = (names: string[]) => {
      const map = new Map<string, number>();
      for (const n of names) map.set(n, (map.get(n) ?? 0) + 1);
      return [...map.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);
    };

    // Quem vê bloqueou esta pessoa (o perfil troca o Seguir por Desbloquear).
    const viewerBlocks =
      viewerId && viewerId !== user.id
        ? (await this.prisma.block.count({ where: { blockerId: viewerId, blockedId: user.id } })) > 0
        : false;
    const { steamId, steamName, ...summary } = user;
    return {
      user: {
        ...summary,
        createdAt: user.createdAt.toISOString(),
        // Selo no perfil: o link é o mesmo perfil público da Steam que a pessoa vinculou.
        steam: steamId ? { name: steamName, profileUrl: `https://steamcommunity.com/profiles/${steamId}` } : null,
      },
      isMe: viewerId === user.id,
      viewerFollows: Boolean(follows),
      viewerBlocks,
      counts: {
        // Jogos importados só com horas (sem status) também contam como jogados.
        played: played.length,
        completed: FINISHED_STATUSES.reduce((n, s) => n + statusCounts[s], 0),
        backlog: statusCounts.BACKLOG,
        thisYear: thisYear.length,
        hours: Math.round(hours._sum.hoursPlayed ?? 0),
        reviews,
        lists,
        followers,
        following,
      },
      favorites: favorites.map((f) => toGameSummary(f.game)),
      statusCounts,
      histogram,
      topGenres: tally(played.flatMap((p) => p.game.genres.map((g) => g.name))),
      topPlatforms: tally(played.flatMap((p) => (p.platform ? [p.platform.name] : []))),
      recentLogs: recentLogs.map(toCheckpointView),
      recentReviews: await toReviewViews(this.prisma, recentReviews),
      currentlyPlaying: playing.map((p) => toGameSummary(p.game)),
    };
  }

  async library(username: string, query: LibraryQuery): Promise<Paginated<LibraryItem>> {
    const userId = await this.findId(username);
    const pageSize = 48;
    const filter: Prisma.UserGameWhereInput =
      query.filter === 'all'
        ? { OR: [{ status: { not: null } }, { rating: { not: null } }, { liked: true }, HAS_HOURS] }
        : query.filter === 'played'
          ? PLAYED_WHERE
          : query.filter === 'liked'
            ? { liked: true }
            : query.filter === 'rated'
              ? { rating: { not: null } }
              : { status: query.filter };
    const where = { userId, ...filter };

    const [rows, total] = await Promise.all([
      this.prisma.userGame.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        select: { ...userGameStateSelect, updatedAt: true, game: { select: gameSummarySelect } },
        ...paginate(query.page, pageSize),
      }),
      this.prisma.userGame.count({ where }),
    ]);

    return paged(
      rows.map(({ game, updatedAt, ...state }) => ({
        game: toGameSummary(game),
        state: toUserGameState({ ...state, game }),
        updatedAt: updatedAt.toISOString(),
      })),
      total,
      query.page,
      pageSize,
    );
  }

  /** "Seu save": jogos em andamento e na fila, para o carrossel da home e do perfil. */
  async queue(username: string): Promise<QueueData> {
    const userId = await this.findId(username);
    const select = {
      ...userGameStateSelect,
      updatedAt: true,
      game: { select: { ...gameSummarySelect, avgHours: true } },
    } satisfies Prisma.UserGameSelect;
    const [playing, backlog] = await Promise.all([
      this.prisma.userGame.findMany({ where: { userId, status: 'PLAYING' }, orderBy: { updatedAt: 'desc' }, take: 30, select }),
      this.prisma.userGame.findMany({ where: { userId, status: 'BACKLOG' }, orderBy: { createdAt: 'desc' }, take: 30, select }),
    ]);
    const toItem = ({ game, updatedAt, ...state }: (typeof playing)[number]): QueueItem => ({
      game: { ...toGameSummary(game), avgHours: game.avgHours },
      state: toUserGameState({ ...state, game }),
      updatedAt: updatedAt.toISOString(),
    });
    return { playing: playing.map(toItem), backlog: backlog.map(toItem) };
  }

  /** Diário: checkpoints (privados só para o dono). */
  async diary(username: string, page: number, viewerId?: string): Promise<Paginated<CheckpointView>> {
    const userId = await this.findId(username);
    const pageSize = 50;
    const where: Prisma.LogEntryWhereInput = { userId, ...visibleCheckpoints(viewerId) };
    const [rows, total] = await Promise.all([
      this.prisma.logEntry.findMany({
        where,
        orderBy: [{ playedOn: 'desc' }, { createdAt: 'desc' }],
        select: checkpointSelect,
        ...paginate(page, pageSize),
      }),
      this.prisma.logEntry.count({ where }),
    ]);
    return paged(rows.map(toCheckpointView), total, page, pageSize);
  }

  /** Reviews: avaliações dos saves. */
  async reviews(username: string, page: number, viewerId?: string): Promise<Paginated<ReviewView>> {
    const userId = await this.findId(username);
    const pageSize = 20;
    const where = { userId, ...hasReview };
    const [rows, total] = await Promise.all([
      this.prisma.save.findMany({
        where,
        orderBy: { reviewedAt: 'desc' },
        select: reviewSelect(viewerId),
        ...paginate(page, pageSize),
      }),
      this.prisma.save.count({ where }),
    ]);
    return paged(await toReviewViews(this.prisma, rows), total, page, pageSize);
  }

  async lists(username: string): Promise<ListSummary[]> {
    const userId = await this.findId(username);
    const rows = await this.prisma.gameList.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: listSummarySelect,
    });
    return toListSummaries(this.prisma, rows);
  }

  /**
   * Seguidores ou quem a pessoa segue, do follow mais recente para o mais antigo. Para quem está
   * logado, cada linha diz se ele segue a pessoa e se ela o segue (2 consultas só sobre a página).
   */
  async connections(
    username: string,
    kind: 'followers' | 'following',
    page: number,
    viewerId?: string,
  ): Promise<Paginated<FollowEntry>> {
    const userId = await this.findId(username);
    const pageSize = 30;
    const where = kind === 'followers' ? { followingId: userId } : { followerId: userId };
    const person = { select: { ...userSummarySelect, bio: true } };
    const query = { where, orderBy: { createdAt: 'desc' as const }, ...paginate(page, pageSize) };
    const [people, total] = await Promise.all([
      kind === 'followers'
        ? this.prisma.follow.findMany({ ...query, select: { follower: person } }).then((r) => r.map((f) => f.follower))
        : this.prisma.follow.findMany({ ...query, select: { following: person } }).then((r) => r.map((f) => f.following)),
      this.prisma.follow.count({ where }),
    ]);
    const ids = people.map((p) => p.id);
    const [iFollow, followMe] =
      viewerId && ids.length
        ? await Promise.all([
            this.prisma.follow.findMany({ where: { followerId: viewerId, followingId: { in: ids } }, select: { followingId: true } }),
            this.prisma.follow.findMany({ where: { followingId: viewerId, followerId: { in: ids } }, select: { followerId: true } }),
          ])
        : [[], []];
    const following = new Set(iFollow.map((f) => f.followingId));
    const followers = new Set(followMe.map((f) => f.followerId));
    const items = people.map((p) => ({ ...p, viewerFollows: following.has(p.id), followsViewer: followers.has(p.id) }));
    return paged(items, total, page, pageSize);
  }

  /** Bloquear ou desbloquear alguém (bloquear desfaz os follows e apaga os avisos entre os dois). */
  async setBlock(viewerId: string, username: string, block: boolean) {
    const targetId = await this.findId(username);
    if (targetId === viewerId) throw new BadRequestException('Você não pode bloquear a si mesmo');
    if (block) await this.blocks.block(viewerId, targetId);
    else await this.blocks.unblock(viewerId, targetId);
    return { blocked: block };
  }

  blockedList(viewerId: string) {
    return this.blocks.list(viewerId);
  }

  async follow(viewerId: string, username: string, follow: boolean) {
    const targetId = await this.findId(username);
    if (targetId === viewerId) throw new BadRequestException('Você não pode seguir a si mesmo');
    if (follow) await this.blocks.assertCanInteract(viewerId, targetId);
    await this.limits.hit('follow', viewerId);
    const key = { followerId: viewerId, followingId: targetId };
    if (follow) {
      // skipDuplicates: seguir de novo (ou dois cliques) não dá erro nem avisa duas vezes.
      const { count } = await this.prisma.follow.createMany({ data: [key], skipDuplicates: true });
      if (count) await this.notifications.notify('FOLLOW', viewerId, targetId);
    } else {
      await this.prisma.follow.deleteMany({ where: key });
      await this.notifications.retract('FOLLOW', viewerId, targetId);
    }
    return { following: follow };
  }

  /** Atividade de quem a pessoa segue: checkpoints públicos. */
  /**
   * Carrossel "Atividade recente": um card por jogo (o checkpoint mais recente), até 18; o histórico
   * fica no diário. Em SQL com DISTINCT ON: o `distinct` do Prisma busca TODOS os checkpoints da pessoa
   * e deduplica em memória.
   */
  private async recentLogs(userId: string, viewerId?: string) {
    // Mesma regra de visibleCheckpoints: o dono vê tudo; os outros, só os públicos.
    const visible = viewerId === userId ? Prisma.empty : Prisma.sql`AND l."isPublic" = true`;
    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM (
        SELECT DISTINCT ON (l."gameId") l."id", l."playedOn", l."createdAt"
        FROM "LogEntry" l
        WHERE l."userId" = ${userId} ${visible}
        ORDER BY l."gameId", l."playedOn" DESC, l."createdAt" DESC
      ) t
      ORDER BY "playedOn" DESC, "createdAt" DESC
      LIMIT 18
    `;
    if (!ids.length) return [];
    const rows = await this.prisma.logEntry.findMany({ where: { id: { in: ids.map((r) => r.id) } }, select: checkpointSelect });
    return inOrder(
      ids.map((r) => r.id),
      rows,
    );
  }

  async suggestions(viewerId: string) {
    // Quem mais registra no diário: conta só os checkpoints de cada pessoa (índice por userId), em vez
    // do orderBy por `logs._count`, que agrega a tabela inteira do diário.
    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT u."id" FROM "User" u
      WHERE u."id" <> ${viewerId}
        AND NOT EXISTS (SELECT 1 FROM "Follow" f WHERE f."followerId" = ${viewerId} AND f."followingId" = u."id")
        AND NOT EXISTS (
          SELECT 1 FROM "Block" b
          WHERE (b."blockerId" = ${viewerId} AND b."blockedId" = u."id") OR (b."blockedId" = ${viewerId} AND b."blockerId" = u."id")
        )
      ORDER BY (SELECT COUNT(*) FROM "LogEntry" l WHERE l."userId" = u."id") DESC
      LIMIT 6
    `;
    if (!ids.length) return [];
    const rows = await this.prisma.user.findMany({
      where: { id: { in: ids.map((r) => r.id) } },
      select: { ...userSummarySelect, bio: true },
    });
    return inOrder(
      ids.map((r) => r.id),
      rows,
    );
  }

  async updateProfile(userId: string, input: UpdateProfileInput) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { displayName: input.displayName, bio: input.bio ?? null },
      select: { ...userSummarySelect, bio: true },
    });
  }
}
