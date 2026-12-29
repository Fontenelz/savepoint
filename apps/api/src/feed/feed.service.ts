import { BadRequestException, Injectable } from '@nestjs/common';
import type { FeedCheckpoint, FeedItem, FeedPage, FeedTab } from '@savepoint/shared';
import type { Prisma } from '@prisma/client';
import { checkpointSelect, hasReview, reviewSelect, toCheckpointView, toReviewViews } from '../core/mappers';
import { BlocksService } from '../core/blocks.service';
import { PrismaService } from '../core/prisma.service';

const PAGE_SIZE = 20;

type Cursor = { at: Date; id: string };

/** Cursor = "<ms>.<id>" do último item entregue (ordem: data desc, id desc). */
function parseCursor(raw?: string): Cursor | null {
  if (!raw) return null;
  const dot = raw.indexOf('.');
  const ms = Number(raw.slice(0, dot));
  const id = raw.slice(dot + 1);
  if (dot < 1 || !Number.isFinite(ms) || !id) throw new BadRequestException('Cursor inválido');
  return { at: new Date(ms), id };
}

/** Itens depois do cursor: data menor, ou mesma data e id menor. */
function after<F extends string>(field: F, c: Cursor | null) {
  if (!c) return {};
  return { OR: [{ [field]: { lt: c.at } }, { [field]: c.at, id: { lt: c.id } }] };
}

/**
 * Feed estilo X: reviews e checkpoints públicos numa linha do tempo, com rolagem infinita.
 * "Para você" = toda a comunidade (sem os próprios itens); "Seguindo" = só quem a pessoa segue.
 * Importações não aparecem: a importação da Steam não cria checkpoints.
 */
@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlocksService,
  ) {}

  async page(tab: FeedTab, viewerId: string | undefined, rawCursor?: string): Promise<FeedPage> {
    if (tab === 'following' && !viewerId) return { items: [], nextCursor: null };
    const cursor = parseCursor(rawCursor);
    const authors: Prisma.UserWhereInput | undefined =
      tab === 'following' ? { followers: { some: { followerId: viewerId } } } : undefined;
    // Fora: a própria pessoa (em "Para você") e quem tem bloqueio com ela, nos dois sentidos.
    const hidden = await this.blocks.hiddenFor(viewerId);
    const out = [...hidden, ...(tab === 'for-you' && viewerId ? [viewerId] : [])];
    const notMe = out.length ? { userId: { notIn: out } } : {};

    // Busca PAGE_SIZE + 1 de cada fonte depois do cursor; a junção ordenada dá a página certa.
    const [reviewRows, checkpointRows] = await Promise.all([
      this.prisma.save.findMany({
        where: {
          ...hasReview,
          reviewedAt: { not: null },
          ...notMe,
          ...(authors ? { user: authors } : {}),
          ...after('reviewedAt', cursor),
        },
        orderBy: [{ reviewedAt: 'desc' }, { id: 'desc' }],
        take: PAGE_SIZE + 1,
        select: reviewSelect(viewerId),
      }),
      this.prisma.logEntry.findMany({
        where: {
          isPublic: true,
          ...notMe,
          ...(authors ? { user: authors } : {}),
          // Fechamento de save com review: a review já conta que a pessoa zerou (evita item duplicado).
          NOT: { kind: 'CLOSED', save: hasReview },
          ...after('createdAt', cursor),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: PAGE_SIZE + 1,
        select: checkpointSelect,
      }),
    ]);

    const merged = [
      ...reviewRows.map((r) => ({ type: 'review' as const, id: r.id, at: r.reviewedAt! })),
      ...checkpointRows.map((c) => ({ type: 'checkpoint' as const, id: c.id, at: c.createdAt })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
    const pageRefs = merged.slice(0, PAGE_SIZE);
    const last = pageRefs.at(-1);
    const nextCursor = merged.length > PAGE_SIZE && last ? `${last.at.getTime()}.${last.id}` : null;

    const keep = new Set(pageRefs.map((r) => r.id));
    const [reviews, checkpoints] = await Promise.all([
      toReviewViews(this.prisma, reviewRows.filter((r) => keep.has(r.id))),
      this.withCounts(checkpointRows.filter((c) => keep.has(c.id)), viewerId),
    ]);
    const byId = new Map<string, FeedItem>([
      ...reviews.map((r) => [r.id, { type: 'review', id: r.id, at: '', review: r }] as [string, FeedItem]),
      ...checkpoints.map((c) => [c.id, { type: 'checkpoint', id: c.id, at: '', checkpoint: c }] as [string, FeedItem]),
    ]);
    const items = pageRefs.map((ref) => ({ ...byId.get(ref.id)!, at: ref.at.toISOString() }));
    return { items, nextCursor };
  }

  /** Curtidas e respostas dos checkpoints da página, contadas só para esses ids. */
  private async withCounts(
    rows: Prisma.LogEntryGetPayload<{ select: typeof checkpointSelect }>[],
    viewerId?: string,
  ): Promise<FeedCheckpoint[]> {
    const ids = rows.map((r) => r.id);
    if (!ids.length) return [];
    const [likes, comments, mine] = await Promise.all([
      this.prisma.checkpointLike.groupBy({ by: ['logId'], where: { logId: { in: ids } }, _count: { _all: true } }),
      this.prisma.checkpointComment.groupBy({ by: ['logId'], where: { logId: { in: ids } }, _count: { _all: true } }),
      viewerId
        ? this.prisma.checkpointLike.findMany({ where: { userId: viewerId, logId: { in: ids } }, select: { logId: true } })
        : [],
    ]);
    const likeCount = new Map(likes.map((l) => [l.logId, l._count._all]));
    const commentCount = new Map(comments.map((c) => [c.logId, c._count._all]));
    const liked = new Set(mine.map((m) => m.logId));
    return rows.map((r) => ({
      ...toCheckpointView(r),
      likeCount: likeCount.get(r.id) ?? 0,
      viewerLiked: liked.has(r.id),
      commentCount: commentCount.get(r.id) ?? 0,
    }));
  }
}
