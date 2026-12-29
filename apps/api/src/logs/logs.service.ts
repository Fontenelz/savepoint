import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { checkpointSchema, type CheckpointDetail, type CheckpointView, type ReviewComment } from '@savepoint/shared';
import type { z } from 'zod';
import { JourneyService } from '../core/journey.service';
import { checkpointSelect, fromDateString, toCheckpointView, userSummarySelect, visibleCheckpoints } from '../core/mappers';
import { NotificationsService } from '../core/notifications.service';
import { PrismaService } from '../core/prisma.service';
import { RateLimitService } from '../core/rate-limit.service';
import { BlocksService } from '../core/blocks.service';
import { StatsService } from '../core/stats.service';

type CheckpointInput = z.output<typeof checkpointSchema>;

/** Checkpoints do diário: registros da jornada dentro do save atual. Não carregam nota nem review. */
@Injectable()
export class LogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stats: StatsService,
    private readonly journey: JourneyService,
    private readonly notifications: NotificationsService,
    private readonly limits: RateLimitService,
    private readonly blocks: BlocksService,
  ) {}

  /**
   * Registra um checkpoint no save atual. Sem save (ou só "Quero jogar"), registrar já significa
   * que a pessoa está jogando: abre o Save 1 e a estante vai para "Jogando".
   */
  async create(userId: string, input: CheckpointInput): Promise<CheckpointView> {
    const game = await this.prisma.game.findUnique({ where: { id: input.gameId }, select: { id: true } });
    if (!game) throw new NotFoundException('Jogo não encontrado');
    const playedOn = fromDateString(input.playedOn)!;

    const created = await this.prisma.$transaction(async (tx) => {
      const entry = await tx.userGame.findUnique({
        where: { userId_gameId: { userId, gameId: game.id } },
        select: { status: true, startedAt: true },
      });

      let save = await this.journey.current(tx, userId, game.id);
      if (!save) {
        // O próprio checkpoint marca o começo: sem checkpoint automático de "começou".
        save = (await this.journey.applyStatus(tx, userId, game.id, 'PLAYING', {
          startedAt: playedOn,
          platformId: input.platformId ?? null,
          checkpoints: false,
        }))!;
      }

      if (input.hours != null || input.platformId) {
        save = await tx.save.update({
          where: { id: save.id },
          data: {
            ...(input.hours != null ? { hours: input.hours } : {}),
            ...(input.platformId ? { platformId: input.platformId } : {}),
          },
        });
      }

      // Estante acompanha o save: "Quero jogar"/sem status passa para o status do save.
      const status = !entry?.status || entry.status === 'BACKLOG' ? save.status : entry.status;
      const sync = {
        status,
        ...(input.platformId ? { platformId: input.platformId } : {}),
        ...(input.hours != null ? { hoursPlayed: input.hours } : {}),
        ...(!entry?.startedAt ? { startedAt: save.startedAt ?? playedOn } : {}),
      };
      await tx.userGame.upsert({
        where: { userId_gameId: { userId, gameId: game.id } },
        create: { userId, gameId: game.id, ...sync },
        update: sync,
      });

      return tx.logEntry.create({
        data: {
          userId,
          gameId: game.id,
          saveId: save.id,
          kind: 'SESSION',
          playedOn,
          platformId: input.platformId ?? null,
          hours: input.hours ?? null,
          note: input.note?.length ? input.note : null,
          spoiler: Boolean(input.note) && input.spoiler,
          isPublic: input.isPublic,
        },
        select: checkpointSelect,
      });
    });

    await this.stats.refreshGame(game.id);
    return toCheckpointView(created);
  }

  /** Página do checkpoint: o checkpoint, curtidas/respostas e a linha do tempo do save. */
  async get(id: string, viewerId?: string): Promise<CheckpointDetail> {
    const row = await this.prisma.logEntry.findFirst({
      where: { id, ...visibleCheckpoints(viewerId) },
      select: { ...checkpointSelect, saveId: true },
    });
    if (!row) throw new NotFoundException('Checkpoint não encontrado');
    const [timeline, likeCount, commentCount, viewerLike] = await Promise.all([
      this.prisma.logEntry.findMany({
        where: { saveId: row.saveId, ...visibleCheckpoints(viewerId) },
        orderBy: [{ playedOn: 'asc' }, { createdAt: 'asc' }],
        take: 100,
        select: checkpointSelect,
      }),
      this.prisma.checkpointLike.count({ where: { logId: id } }),
      this.prisma.checkpointComment.count({ where: { logId: id } }),
      viewerId ? this.prisma.checkpointLike.findUnique({ where: { userId_logId: { userId: viewerId, logId: id } } }) : null,
    ]);
    return {
      ...toCheckpointView(row),
      likeCount,
      viewerLiked: Boolean(viewerLike),
      commentCount,
      timeline: timeline.map(toCheckpointView),
    };
  }

  // ─── Curtidas e respostas (mesmas regras das reviews) ─────────────────────
  // Só em checkpoints que a pessoa pode ver: privado é só do dono.

  private async visible(id: string, viewerId?: string) {
    const row = await this.prisma.logEntry.findFirst({
      where: { id, ...visibleCheckpoints(viewerId) },
      select: { userId: true, isPublic: true },
    });
    if (!row) throw new NotFoundException('Checkpoint não encontrado');
    return row;
  }

  async toggleLike(userId: string, logId: string) {
    const log = await this.visible(logId, userId);
    if (log.userId === userId) throw new BadRequestException('Você não pode curtir o próprio checkpoint.');
    await this.blocks.assertCanInteract(userId, log.userId);
    await this.limits.hit('like', userId);
    const key = { userId_logId: { userId, logId } };
    const existing = await this.prisma.checkpointLike.findUnique({ where: key });
    if (existing) {
      await this.prisma.checkpointLike.delete({ where: key });
      await this.notifications.retract('CHECKPOINT_LIKE', userId, log.userId, { logId });
    } else {
      await this.prisma.checkpointLike.create({ data: { userId, logId } });
      await this.notifications.notify('CHECKPOINT_LIKE', userId, log.userId, { logId });
    }
    const likeCount = await this.prisma.checkpointLike.count({ where: { logId } });
    return { liked: !existing, likeCount };
  }

  async comments(logId: string, viewerId?: string): Promise<ReviewComment[]> {
    const log = await this.visible(logId, viewerId);
    const hidden = await this.blocks.hiddenFor(viewerId);
    const rows = await this.prisma.checkpointComment.findMany({
      where: { logId, ...(hidden.length ? { userId: { notIn: hidden } } : {}) },
      orderBy: { createdAt: 'asc' },
      take: 200,
      select: { id: true, body: true, createdAt: true, userId: true, user: { select: userSummarySelect } },
    });
    return rows.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      user: c.user,
      canDelete: Boolean(viewerId) && (c.userId === viewerId || log.userId === viewerId),
    }));
  }

  async addComment(userId: string, logId: string, body: string): Promise<ReviewComment> {
    const log = await this.visible(logId, userId);
    await this.blocks.assertCanInteract(userId, log.userId);
    await this.limits.hit('comment', userId);
    const c = await this.prisma.checkpointComment.create({
      data: { logId, userId, body },
      select: { id: true, body: true, createdAt: true, user: { select: userSummarySelect } },
    });
    await this.notifications.notify('CHECKPOINT_COMMENT', userId, log.userId, { logId, commentId: c.id }, body);
    // Checkpoint privado: só a dona vê, então não há conversa para avisar.
    if (log.isPublic) {
      const before = await this.prisma.checkpointComment.findMany({
        where: { logId, id: { not: c.id } },
        distinct: ['userId'],
        select: { userId: true },
      });
      await this.notifications.notifyThread(
        'CHECKPOINT_REPLY',
        userId,
        log.userId,
        before.map((b) => b.userId),
        { logId, commentId: c.id },
        body,
      );
    }
    return { ...c, createdAt: c.createdAt.toISOString(), canDelete: true };
  }

  /** Autor da resposta ou dono do checkpoint podem apagar. */
  async removeComment(userId: string, commentId: string) {
    const c = await this.prisma.checkpointComment.findUnique({
      where: { id: commentId },
      select: { userId: true, log: { select: { userId: true } } },
    });
    if (!c) throw new NotFoundException('Resposta não encontrada');
    if (c.userId !== userId && c.log.userId !== userId) throw new ForbiddenException();
    await this.prisma.checkpointComment.delete({ where: { id: commentId } });
    await this.notifications.retractComment(commentId);
  }

  /** Mostrar/esconder um checkpoint dos outros. */
  async setVisibility(userId: string, id: string, isPublic: boolean) {
    await this.owned(userId, id);
    await this.prisma.logEntry.update({ where: { id }, data: { isPublic } });
    return { isPublic };
  }

  async remove(userId: string, id: string) {
    await this.owned(userId, id);
    await this.prisma.logEntry.delete({ where: { id } });
  }

  private async owned(userId: string, id: string) {
    const row = await this.prisma.logEntry.findUnique({ where: { id }, select: { userId: true } });
    if (!row) throw new NotFoundException('Checkpoint não encontrado');
    if (row.userId !== userId) throw new ForbiddenException();
  }
}
