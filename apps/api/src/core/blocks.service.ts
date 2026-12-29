import { ForbiddenException, Injectable } from '@nestjs/common';
import type { UserSummary } from '@savepoint/shared';
import { userSummarySelect } from './mappers';
import { PrismaService } from './prisma.service';

/** Onde aparece um bloqueio entre duas pessoas, em qualquer sentido. */
export const blockBetween = (a: string, b: string) => ({
  OR: [
    { blockerId: a, blockedId: b },
    { blockerId: b, blockedId: a },
  ],
});

/**
 * Bloqueio: vale nos dois sentidos. Ninguém segue, curte ou responde o conteúdo do outro, os avisos
 * entre os dois somem e cada um deixa de ver o outro no feed, nas respostas e nas sugestões.
 * Bloquear desfaz os follows entre os dois.
 */
@Injectable()
export class BlocksService {
  constructor(private readonly prisma: PrismaService) {}

  async blocked(a: string, b: string) {
    if (a === b) return false;
    return (await this.prisma.block.count({ where: blockBetween(a, b) })) > 0;
  }

  /** Recusa curtir, responder ou seguir quando há bloqueio entre as duas pessoas. */
  async assertCanInteract(actorId: string, otherId: string) {
    if (await this.blocked(actorId, otherId)) {
      throw new ForbiddenException('Não é possível interagir com esta pessoa.');
    }
  }

  /** Quem a pessoa não deve ver: quem ela bloqueou e quem a bloqueou. */
  async hiddenFor(viewerId: string | undefined): Promise<string[]> {
    if (!viewerId) return [];
    const rows = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    });
    return rows.map((r) => (r.blockerId === viewerId ? r.blockedId : r.blockerId));
  }

  async block(blockerId: string, blockedId: string) {
    await this.prisma.$transaction([
      this.prisma.block.upsert({
        where: { blockerId_blockedId: { blockerId, blockedId } },
        create: { blockerId, blockedId },
        update: {},
      }),
      this.prisma.follow.deleteMany({
        where: {
          OR: [
            { followerId: blockerId, followingId: blockedId },
            { followerId: blockedId, followingId: blockerId },
          ],
        },
      }),
      this.prisma.notification.deleteMany({
        where: {
          OR: [
            { userId: blockerId, actorId: blockedId },
            { userId: blockedId, actorId: blockerId },
          ],
        },
      }),
    ]);
  }

  async unblock(blockerId: string, blockedId: string) {
    await this.prisma.block.deleteMany({ where: { blockerId, blockedId } });
  }

  /** Quem a pessoa bloqueou, do mais recente para o mais antigo. */
  async list(blockerId: string): Promise<(UserSummary & { blockedAt: string })[]> {
    const rows = await this.prisma.block.findMany({
      where: { blockerId },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: { createdAt: true, blocked: { select: userSummarySelect } },
    });
    return rows.map((r) => ({ ...r.blocked, blockedAt: r.createdAt.toISOString() }));
  }
}
