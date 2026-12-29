import { BadRequestException, HttpStatus, NotFoundException } from '@nestjs/common';
import { reportSchema } from '@savepoint/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGame, createUser, prisma, resetDb } from '../../test/db';
import { library, logs, reports, saves } from '../../test/services';
import { LIMITS } from '../core/rate-limit.service';
import { isAdmin } from './reports.service';

type U = { id: string; username: string };

describe('denúncias', () => {
  let dona: U;
  let ana: U;
  let bia: U;
  let saveId: string;
  let logId: string;

  beforeEach(async () => {
    await resetDb();
    [dona, ana, bia] = await Promise.all(['dona', 'ana', 'bia'].map((username) => createUser({ username })));
    const gameId = (await createGame('Hades')).id;
    await library.upsert(dona.id, gameId, { status: 'PLAYING' });
    await library.upsert(dona.id, gameId, { status: 'COMPLETED' });
    saveId = (await prisma.save.findFirstOrThrow({ where: { userId: dona.id } })).id;
    await saves.review(dona.id, saveId, { rating: 9, review: 'Texto ofensivo aqui', spoiler: false, liked: false, official: true });
    logId = (await prisma.logEntry.findFirstOrThrow({ where: { saveId, kind: 'STARTED' } })).id;
  });

  afterEach(() => {
    delete process.env.ADMIN_USERNAMES;
  });

  it('guarda dono, cópia do texto e link de cada tipo de alvo', async () => {
    const rc = await saves.addComment(dona.id, saveId, 'resposta da dona');
    const cc = await logs.addComment(dona.id, logId, 'no checkpoint');
    await reports.create(ana.id, { targetType: 'USER', targetId: dona.id, reason: 'SPAM' });
    await reports.create(ana.id, { targetType: 'REVIEW', targetId: saveId, reason: 'HATE' });
    await reports.create(ana.id, { targetType: 'CHECKPOINT', targetId: logId, reason: 'SPAM' });
    await reports.create(ana.id, { targetType: 'REVIEW_COMMENT', targetId: rc.id, reason: 'HARASSMENT' });
    await reports.create(ana.id, { targetType: 'CHECKPOINT_COMMENT', targetId: cc.id, reason: 'SPOILER' });

    const rows = await prisma.report.findMany({ orderBy: { createdAt: 'asc' }, select: { targetType: true, targetUserId: true, excerpt: true, path: true } });
    expect(rows.every((r) => r.targetUserId === dona.id)).toBe(true);
    expect(rows.map((r) => r.path)).toEqual([
      '/u/dona',
      `/u/dona/reviews/${saveId}`,
      `/u/dona/checkpoints/${logId}`,
      `/u/dona/reviews/${saveId}`,
      `/u/dona/checkpoints/${logId}`,
    ]);
    expect(rows[1]!.excerpt).toBe('Texto ofensivo aqui');
    expect(rows[3]!.excerpt).toBe('resposta da dona');
  });

  it('não dá para denunciar o próprio conteúdo nem algo que não existe ou não se vê', async () => {
    await expect(reports.create(dona.id, { targetType: 'REVIEW', targetId: saveId, reason: 'SPAM' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(reports.create(ana.id, { targetType: 'REVIEW', targetId: 'nada', reason: 'SPAM' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await prisma.logEntry.update({ where: { id: logId }, data: { isPublic: false } });
    await expect(reports.create(ana.id, { targetType: 'CHECKPOINT', targetId: logId, reason: 'SPAM' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('denunciar de novo atualiza o motivo e reabre, sem duplicar', async () => {
    await reports.create(ana.id, { targetType: 'REVIEW', targetId: saveId, reason: 'SPAM' });
    const [r] = await reports.list('OPEN');
    await reports.setStatus(r!.id, 'DISMISSED');
    await reports.create(ana.id, { targetType: 'REVIEW', targetId: saveId, reason: 'HATE' });
    const rows = await prisma.report.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ reason: 'HATE', status: 'OPEN', resolvedAt: null });
  });

  it('a moderação vê quantas pessoas denunciaram o mesmo alvo e muda o status', async () => {
    await reports.create(ana.id, { targetType: 'REVIEW', targetId: saveId, reason: 'SPAM' });
    await reports.create(bia.id, { targetType: 'REVIEW', targetId: saveId, reason: 'HATE' });
    await reports.create(ana.id, { targetType: 'USER', targetId: dona.id, reason: 'SPAM' });
    const open = await reports.list('OPEN');
    expect(open.map((r) => [r.targetType, r.sameTarget])).toEqual([
      ['REVIEW', 2],
      ['REVIEW', 2],
      ['USER', 1],
    ]);
    expect(open[0]!.reporter.username).toBe('ana');
    expect(open[0]!.targetUser.username).toBe('dona');

    await reports.setStatus(open[0]!.id, 'RESOLVED');
    expect(await reports.list('OPEN')).toHaveLength(2);
    expect((await reports.list('RESOLVED')).map((r) => r.id)).toEqual([open[0]!.id]);
  });

  it('tem limite de frequência', async () => {
    const others = await Promise.all(Array.from({ length: LIMITS.report.max + 1 }, (_, i) => createUser({ username: `x${i}` })));
    for (const u of others.slice(0, LIMITS.report.max)) {
      await reports.create(ana.id, { targetType: 'USER', targetId: u.id, reason: 'SPAM' });
    }
    await expect(
      reports.create(ana.id, { targetType: 'USER', targetId: others.at(-1)!.id, reason: 'SPAM' }),
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
  });

  it('"Outro motivo" exige explicação', () => {
    expect(reportSchema.safeParse({ targetType: 'USER', targetId: 'x', reason: 'OTHER' }).success).toBe(false);
    expect(reportSchema.safeParse({ targetType: 'USER', targetId: 'x', reason: 'OTHER', details: 'Fingindo ser outra pessoa' }).success).toBe(true);
    expect(reportSchema.safeParse({ targetType: 'USER', targetId: 'x', reason: 'SPAM' }).success).toBe(true);
  });

  it('só quem está em ADMIN_USERNAMES modera', () => {
    expect(isAdmin('ana')).toBe(false);
    process.env.ADMIN_USERNAMES = 'Demo, ana';
    expect(isAdmin('ana')).toBe(true);
    expect(isAdmin('demo')).toBe(true);
    expect(isAdmin('bia')).toBe(false);
  });
});
