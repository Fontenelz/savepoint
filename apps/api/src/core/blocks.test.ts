import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, createUser, prisma, resetDb } from '../../test/db';
import { feed, library, logs, notifications, saves, users } from '../../test/services';

type U = { id: string; username: string };

describe('bloquear', () => {
  let dona: U;
  let chato: U;
  let ana: U;
  let saveId: string;
  let logId: string;

  beforeEach(async () => {
    await resetDb();
    [dona, chato, ana] = await Promise.all(['dona', 'chato', 'ana'].map((username) => createUser({ username })));
    const gameId = (await createGame('Hades')).id;
    await library.upsert(dona.id, gameId, { status: 'PLAYING' });
    await library.upsert(dona.id, gameId, { status: 'COMPLETED' });
    saveId = (await prisma.save.findFirstOrThrow({ where: { userId: dona.id } })).id;
    await saves.review(dona.id, saveId, { rating: 9, review: 'Muito bom', spoiler: false, liked: false, official: true });
    logId = (await prisma.logEntry.findFirstOrThrow({ where: { saveId, kind: 'STARTED' } })).id;
  });

  it('desfaz os follows nos dois sentidos e apaga os avisos entre os dois', async () => {
    await users.follow(chato.id, 'dona', true);
    await users.follow(dona.id, 'chato', true);
    await saves.toggleLike(chato.id, saveId);
    await users.follow(ana.id, 'dona', true);
    expect(await notifications.unreadCount(dona.id)).toBe(3);

    await users.setBlock(dona.id, 'chato', true);
    expect(await prisma.follow.count({ where: { OR: [{ followerId: chato.id }, { followingId: chato.id }] } })).toBe(0);
    // Só sobra o aviso da Ana.
    expect((await notifications.list(dona.id)).map((n) => n.actors[0]!.username)).toEqual(['ana']);
    expect(await notifications.unreadCount(chato.id)).toBe(0);
  });

  it('ninguém segue, curte ou responde o outro (nos dois sentidos)', async () => {
    await users.setBlock(dona.id, 'chato', true);
    await expect(users.follow(chato.id, 'dona', true)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(users.follow(dona.id, 'chato', true)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(saves.toggleLike(chato.id, saveId)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(saves.addComment(chato.id, saveId, 'oi')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(logs.toggleLike(chato.id, logId)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(logs.addComment(chato.id, logId, 'oi')).rejects.toBeInstanceOf(ForbiddenException);
    expect(await prisma.reviewComment.count()).toBe(0);
    // Deixar de seguir continua permitido (não dá erro).
    await expect(users.follow(chato.id, 'dona', false)).resolves.toBeTruthy();
  });

  it('respostas de quem tem bloqueio somem para os dois, mas não para os outros', async () => {
    // Na review da Ana, o chato e a dona respondem; depois a dona bloqueia o chato.
    const anaGame = (await createGame('Celeste')).id;
    await library.upsert(ana.id, anaGame, { status: 'PLAYING' });
    await library.upsert(ana.id, anaGame, { status: 'COMPLETED' });
    const anaSave = (await prisma.save.findFirstOrThrow({ where: { userId: ana.id } })).id;
    await saves.review(ana.id, anaSave, { rating: 8, review: 'Bom', spoiler: false, liked: false, official: true });
    await saves.addComment(chato.id, anaSave, 'do chato');
    await saves.addComment(dona.id, anaSave, 'da dona');
    await users.setBlock(dona.id, 'chato', true);

    const bodies = async (viewer?: U) => (await saves.comments(anaSave, viewer?.id)).map((c) => c.body);
    expect(await bodies(dona)).toEqual(['da dona']);
    expect(await bodies(chato)).toEqual(['do chato']);
    expect(await bodies(ana)).toEqual(['do chato', 'da dona']);
    expect(await bodies()).toEqual(['do chato', 'da dona']);
  });

  it('quem respondeu na mesma conversa não recebe aviso de quem tem bloqueio com ele', async () => {
    const anaGame = (await createGame('Celeste')).id;
    await library.upsert(ana.id, anaGame, { status: 'PLAYING' });
    await library.upsert(ana.id, anaGame, { status: 'COMPLETED' });
    const anaSave = (await prisma.save.findFirstOrThrow({ where: { userId: ana.id } })).id;
    await saves.review(ana.id, anaSave, { rating: 8, review: 'Bom', spoiler: false, liked: false, official: true });
    await saves.addComment(dona.id, anaSave, 'da dona');
    await users.setBlock(dona.id, 'chato', true);
    await saves.addComment(chato.id, anaSave, 'do chato');
    expect(await prisma.notification.count({ where: { userId: dona.id, type: 'REVIEW_REPLY' } })).toBe(0);
  });

  it('o feed esconde quem tem bloqueio, nos dois sentidos', async () => {
    const authors = async (viewer?: U) =>
      (await feed.page('for-you', viewer?.id)).items.map((i) => (i.type === 'review' ? i.review.user.username : i.checkpoint.user.username));
    expect(await authors(chato)).toContain('dona');
    await users.setBlock(dona.id, 'chato', true);
    expect(await authors(chato)).not.toContain('dona');
    expect(await authors(ana)).toContain('dona');
  });

  it('sugestões de quem seguir não mostram quem tem bloqueio', async () => {
    expect((await users.suggestions(chato.id)).map((u) => u.username)).toContain('dona');
    await users.setBlock(dona.id, 'chato', true);
    expect((await users.suggestions(chato.id)).map((u) => u.username)).not.toContain('dona');
    expect((await users.suggestions(dona.id)).map((u) => u.username)).not.toContain('chato');
  });

  it('perfil diz se quem vê bloqueou; desbloquear volta a permitir interagir', async () => {
    await users.setBlock(dona.id, 'chato', true);
    expect((await users.profile('chato', dona.id)).viewerBlocks).toBe(true);
    // Quem foi bloqueado não fica sabendo pelo perfil.
    expect((await users.profile('dona', chato.id)).viewerBlocks).toBe(false);
    expect((await users.blockedList(dona.id)).map((u) => u.username)).toEqual(['chato']);

    await users.setBlock(dona.id, 'chato', false);
    expect(await users.blockedList(dona.id)).toEqual([]);
    await expect(users.follow(chato.id, 'dona', true)).resolves.toEqual({ following: true });
  });

  it('não dá para bloquear a si mesmo; bloquear de novo não duplica', async () => {
    await expect(users.setBlock(dona.id, 'dona', true)).rejects.toThrow();
    await users.setBlock(dona.id, 'chato', true);
    await users.setBlock(dona.id, 'chato', true);
    expect(await prisma.block.count()).toBe(1);
  });
});
