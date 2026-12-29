import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AdminReport, ReportInput, ReportStatus } from '@savepoint/shared';
import { userSummarySelect, visibleCheckpoints } from '../core/mappers';
import { PrismaService } from '../core/prisma.service';
import { RateLimitService } from '../core/rate-limit.service';

const EXCERPT = 300;
const clip = (s: string | null | undefined) => {
  if (!s) return null;
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > EXCERPT ? `${one.slice(0, EXCERPT - 1).trimEnd()}…` : one;
};

/** Quem modera: usernames em ADMIN_USERNAMES (separados por vírgula). Sem a variável, ninguém. */
export function isAdmin(username: string) {
  return (process.env.ADMIN_USERNAMES ?? '')
    .split(',')
    .map((u) => u.trim().toLowerCase())
    .filter(Boolean)
    .includes(username.toLowerCase());
}

/**
 * Denúncias. A pessoa denunciada não é avisada; a denúncia guarda o dono do conteúdo, uma cópia do
 * texto e o link, para a moderação ver mesmo que o conteúdo seja apagado depois.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: RateLimitService,
  ) {}

  async create(reporterId: string, input: ReportInput) {
    const target = await this.resolve(reporterId, input.targetType, input.targetId);
    if (target.userId === reporterId) throw new BadRequestException('Você não pode denunciar o próprio conteúdo.');
    await this.limits.hit('report', reporterId);
    const data = { reason: input.reason, details: input.details?.trim() || null, excerpt: clip(target.excerpt), path: target.path };
    await this.prisma.report.upsert({
      where: { reporterId_targetType_targetId: { reporterId, targetType: input.targetType, targetId: input.targetId } },
      create: { reporterId, targetType: input.targetType, targetId: input.targetId, targetUserId: target.userId, ...data },
      // Denunciar de novo atualiza o motivo e reabre, se já tinha sido analisada.
      update: { ...data, status: 'OPEN', resolvedAt: null, createdAt: new Date() },
    });
    return { reported: true };
  }

  /** Dono, texto e página do alvo; só o que quem denuncia consegue ver. */
  private async resolve(viewerId: string, type: ReportInput['targetType'], id: string) {
    const notFound = () => new NotFoundException('Conteúdo não encontrado');
    switch (type) {
      case 'USER': {
        const u = await this.prisma.user.findUnique({ where: { id }, select: { id: true, username: true, bio: true } });
        if (!u) throw notFound();
        return { userId: u.id, excerpt: u.bio, path: `/u/${u.username}` };
      }
      case 'REVIEW': {
        const s = await this.prisma.save.findFirst({
          where: { id, review: { not: null } },
          select: { userId: true, review: true, user: { select: { username: true } } },
        });
        if (!s) throw notFound();
        return { userId: s.userId, excerpt: s.review, path: `/u/${s.user.username}/reviews/${id}` };
      }
      case 'CHECKPOINT': {
        const l = await this.prisma.logEntry.findFirst({
          where: { id, ...visibleCheckpoints(viewerId) },
          select: { userId: true, note: true, user: { select: { username: true } } },
        });
        if (!l) throw notFound();
        return { userId: l.userId, excerpt: l.note, path: `/u/${l.user.username}/checkpoints/${id}` };
      }
      case 'REVIEW_COMMENT': {
        const c = await this.prisma.reviewComment.findUnique({
          where: { id },
          select: { userId: true, body: true, saveId: true, save: { select: { user: { select: { username: true } } } } },
        });
        if (!c) throw notFound();
        return { userId: c.userId, excerpt: c.body, path: `/u/${c.save.user.username}/reviews/${c.saveId}` };
      }
      case 'CHECKPOINT_COMMENT': {
        const c = await this.prisma.checkpointComment.findFirst({
          where: { id, log: visibleCheckpoints(viewerId) },
          select: { userId: true, body: true, logId: true, log: { select: { user: { select: { username: true } } } } },
        });
        if (!c) throw notFound();
        return { userId: c.userId, excerpt: c.body, path: `/u/${c.log.user.username}/checkpoints/${c.logId}` };
      }
    }
  }

  // ─── Moderação ─────────────────────────────────────────────────────────

  async list(status: ReportStatus): Promise<AdminReport[]> {
    const rows = await this.prisma.report.findMany({
      where: { status },
      orderBy: { createdAt: status === 'OPEN' ? 'asc' : 'desc' },
      take: 200,
      select: {
        id: true,
        targetType: true,
        targetId: true,
        reason: true,
        details: true,
        excerpt: true,
        path: true,
        status: true,
        createdAt: true,
        reporter: { select: userSummarySelect },
        targetUser: { select: userSummarySelect },
      },
    });
    const counts = rows.length
      ? await this.prisma.report.groupBy({
          by: ['targetType', 'targetId'],
          where: { status: 'OPEN', targetId: { in: [...new Set(rows.map((r) => r.targetId))] } },
          _count: { _all: true },
        })
      : [];
    const count = new Map(counts.map((c) => [`${c.targetType}:${c.targetId}`, c._count._all]));
    return rows.map(({ targetId, ...r }) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      sameTarget: count.get(`${r.targetType}:${targetId}`) ?? 1,
    }));
  }

  async setStatus(id: string, status: ReportStatus) {
    const r = await this.prisma.report.update({
      where: { id },
      data: { status, resolvedAt: status === 'OPEN' ? null : new Date() },
      select: { id: true, status: true },
    });
    return r;
  }
}
