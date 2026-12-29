import { Injectable } from '@nestjs/common';
import type { NotificationType as DbType, Prisma } from '@prisma/client';
import type { NotificationItem, NotificationTarget } from '@savepoint/shared';
import { blockBetween } from './blocks.service';
import { userSummarySelect } from './mappers';
import { PrismaService } from './prisma.service';

/** Eventos lidos para montar o sino (os grupos saem destes). */
const SCAN = 200;
/** Grupos devolvidos. */
const LIMIT = 40;
const EXCERPT = 140;

/** Não lidas que aparecem na lista (sem avisos de review que perdeu o texto). Usado também no /auth/me. */
export const unreadWhere: Prisma.NotificationWhereInput = {
  readAt: null,
  OR: [{ saveId: null }, { save: { review: { not: null } } }],
  // Checkpoint que virou privado: quem só participava da conversa não o vê mais.
  NOT: { type: 'CHECKPOINT_REPLY', log: { isPublic: false } },
};

type Target = { saveId?: string; logId?: string; commentId?: string };

/**
 * Notificações: curtidas e respostas em reviews e checkpoints, e novos seguidores.
 * - Ninguém é notificado das próprias ações, nem das de quem tem bloqueio com ele.
 * - Repetir a ação (curtir de novo) não duplica: o aviso antigo é trocado pelo novo.
 * - Desfazer a ação (descurtir, apagar a resposta, deixar de seguir) apaga o aviso.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notify(type: DbType, actorId: string, userId: string, target: Target = {}, excerpt?: string) {
    if (actorId === userId) return;
    if (await this.prisma.block.count({ where: blockBetween(actorId, userId) })) return;
    await this.prisma.$transaction([
      // Respostas são eventos diferentes (cada uma tem o seu aviso); o resto é um por pessoa e alvo.
      ...(target.commentId ? [] : [this.prisma.notification.deleteMany({ where: this.key(type, actorId, userId, target) })]),
      this.prisma.notification.create({
        data: {
          type,
          actorId,
          userId,
          saveId: target.saveId ?? null,
          logId: target.logId ?? null,
          commentId: target.commentId ?? null,
          excerpt: excerpt ? clip(excerpt) : null,
        },
      }),
    ]);
  }

  /**
   * Resposta numa conversa: avisa quem já respondeu antes (uma vez por pessoa), menos quem respondeu
   * agora e o dono (que recebe o aviso próprio). Apagar a resposta apaga estes avisos (mesmo commentId).
   */
  async notifyThread(
    type: 'REVIEW_REPLY' | 'CHECKPOINT_REPLY',
    actorId: string,
    ownerId: string,
    participantIds: string[],
    target: Target & { commentId: string },
    excerpt: string,
  ) {
    let to = [...new Set(participantIds)].filter((id) => id !== actorId && id !== ownerId);
    if (!to.length) return;
    // Sem aviso entre quem tem bloqueio (em qualquer sentido) com quem respondeu.
    const blocked = new Set(
      (
        await this.prisma.block.findMany({
          where: { OR: [{ blockerId: actorId, blockedId: { in: to } }, { blockedId: actorId, blockerId: { in: to } }] },
          select: { blockerId: true, blockedId: true },
        })
      ).map((b) => (b.blockerId === actorId ? b.blockedId : b.blockerId)),
    );
    to = to.filter((id) => !blocked.has(id));
    if (!to.length) return;
    await this.prisma.notification.createMany({
      data: to.map((userId) => ({
        type,
        actorId,
        userId,
        saveId: target.saveId ?? null,
        logId: target.logId ?? null,
        commentId: target.commentId,
        excerpt: clip(excerpt),
      })),
    });
  }

  /** Desfaz o aviso de uma ação desfeita (descurtir, deixar de seguir). */
  async retract(type: DbType, actorId: string, userId: string, target: Target = {}) {
    await this.prisma.notification.deleteMany({ where: this.key(type, actorId, userId, target) });
  }

  /** Resposta apagada: some o aviso dela. */
  async retractComment(commentId: string) {
    await this.prisma.notification.deleteMany({ where: { commentId } });
  }

  async list(userId: string): Promise<NotificationItem[]> {
    const rows = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: SCAN,
      select: {
        id: true,
        type: true,
        excerpt: true,
        readAt: true,
        createdAt: true,
        saveId: true,
        logId: true,
        actor: { select: userSummarySelect },
        save: { select: { review: true, user: { select: { username: true } }, game: { select: { slug: true, title: true } } } },
        log: { select: { isPublic: true, user: { select: { username: true } }, game: { select: { slug: true, title: true } } } },
      },
    });

    const groups = new Map<string, NotificationItem>();
    for (const r of rows) {
      // Review apagada (texto removido): a página dela não existe mais, então o aviso some da lista.
      if (r.save && !r.save.review) continue;
      // Checkpoint que virou privado: só a dona o vê, e ela não recebe CHECKPOINT_REPLY.
      if (r.type === 'CHECKPOINT_REPLY' && r.log && !r.log.isPublic) continue;
      const target: NotificationTarget | null = r.save
        ? { kind: 'review', saveId: r.saveId!, owner: r.save.user.username, game: r.save.game }
        : r.log
          ? { kind: 'checkpoint', logId: r.logId!, owner: r.log.user.username, game: r.log.game }
          : r.type === 'FOLLOW'
            ? { kind: 'user' }
            : null;
      if (!target) continue;
      // Seguidores: um grupo só para os não lidos e outro para os lidos.
      const key = `${r.type}:${r.saveId ?? r.logId ?? (r.readAt ? 'lidos' : 'novos')}`;
      const g = groups.get(key);
      if (!g) {
        if (groups.size >= LIMIT) continue;
        groups.set(key, {
          id: r.id,
          type: r.type,
          actors: [r.actor],
          actorCount: 1,
          target,
          excerpt: r.excerpt,
          unread: !r.readAt,
          createdAt: r.createdAt.toISOString(),
        });
        continue;
      }
      if (!g.actors.some((a) => a.id === r.actor.id)) {
        g.actorCount++;
        if (g.actors.length < 3) g.actors.push(r.actor);
      }
      if (!r.readAt) g.unread = true;
    }
    return [...groups.values()];
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, ...unreadWhere } });
  }

  async markAllRead(userId: string) {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { marked: count };
  }

  private key(type: DbType, actorId: string, userId: string, t: Target): Prisma.NotificationWhereInput {
    return { type, actorId, userId, saveId: t.saveId ?? null, logId: t.logId ?? null };
  }
}

function clip(s: string) {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > EXCERPT ? `${one.slice(0, EXCERPT - 1).trimEnd()}…` : one;
}
