import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, createUser, prisma, resetDb } from '../../test/db';
import { auth, library, logs, notifications, saves, users } from '../../test/services';

describe('notificações', () => {
  let owner: { id: string; username: string };
  let fan: { id: string; username: string };
  let gameId: string;
  let saveId: string;
  let logId: string;

  beforeEach(async () => {
    await resetDb();
    owner = await createUser({ username: 'dona' });
    fan = await createUser({ username: 'fa' });
    gameId = (await createGame('Hades')).id;
    // Checkpoint público (início do save) e review publicada no mesmo save.
    await library.upsert(owner.id, gameId, { status: 'PLAYING' });
    await library.upsert(owner.id, gameId, { status: 'COMPLETED' });
    const save = await prisma.save.findFirstOrThrow({ where: { userId: owner.id, gameId } });
    saveId = save.id;
    await saves.review(owner.id, saveId, { rating: 9, review: 'Muito bom', spoiler: false, liked: false, official: true });
    logId = (await prisma.logEntry.findFirstOrThrow({ where: { saveId, kind: 'STARTED' } })).id;
  });

  const list = () => notifications.list(owner.id);
  const count = () => notifications.unreadCount(owner.id);

  it('curtir a review avisa a dona; descurtir apaga o aviso', async () => {
    await saves.toggleLike(fan.id, saveId);
    const [item] = await list();
    expect(item).toMatchObject({
      type: 'REVIEW_LIKE',
      actorCount: 1,
      unread: true,
      target: { kind: 'review', saveId, owner: 'dona', game: { title: 'Hades' } },
    });
    expect(item.actors[0].username).toBe('fa');

    await saves.toggleLike(fan.id, saveId);
    expect(await list()).toHaveLength(0);
  });

  it('review apagada some da lista (o link daria 404)', async () => {
    await saves.toggleLike(fan.id, saveId);
    await saves.review(owner.id, saveId, { rating: 9, review: '', spoiler: false, liked: false, official: true });
    expect(await list()).toHaveLength(0);
    expect(await count()).toBe(0);
    expect((await auth.me(owner.id)).unreadNotifications).toBe(0);
  });

  it('curtir de novo não duplica', async () => {
    await saves.toggleLike(fan.id, saveId);
    await saves.toggleLike(fan.id, saveId);
    await saves.toggleLike(fan.id, saveId);
    expect(await prisma.notification.count()).toBe(1);
  });

  it('ninguém é avisado das próprias ações', async () => {
    await saves.toggleLike(owner.id, saveId);
    await saves.addComment(owner.id, saveId, 'Eu mesma');
    await logs.toggleLike(owner.id, logId);
    expect(await prisma.notification.count()).toBe(0);
  });

  it('resposta na review avisa com o trecho; apagar a resposta apaga o aviso', async () => {
    const c = await saves.addComment(fan.id, saveId, `Concordo   demais! ${'a'.repeat(200)}`);
    const [item] = await list();
    expect(item.type).toBe('REVIEW_COMMENT');
    expect(item.excerpt?.startsWith('Concordo demais!')).toBe(true);
    expect(item.excerpt?.length).toBeLessThanOrEqual(140);

    await saves.removeComment(owner.id, c.id);
    expect(await list()).toHaveLength(0);
  });

  it('curtida e resposta em checkpoint', async () => {
    await logs.toggleLike(fan.id, logId);
    await logs.addComment(fan.id, logId, 'Boa sessão');
    const items = await list();
    expect(items.map((i) => i.type).sort()).toEqual(['CHECKPOINT_COMMENT', 'CHECKPOINT_LIKE']);
    expect(items[0].target).toMatchObject({ kind: 'checkpoint', logId, owner: 'dona' });
  });

  it('seguir avisa uma vez; deixar de seguir apaga', async () => {
    await users.follow(fan.id, 'dona', true);
    await users.follow(fan.id, 'dona', true);
    expect(await list()).toMatchObject([{ type: 'FOLLOW', target: { kind: 'user' }, actorCount: 1 }]);
    await users.follow(fan.id, 'dona', false);
    expect(await list()).toHaveLength(0);
  });

  it('agrupa várias pessoas no mesmo alvo (3 rostos + total)', async () => {
    const others = await Promise.all(['b', 'c', 'd'].map((u) => createUser({ username: u })));
    for (const u of [fan, ...others]) await saves.toggleLike(u.id, saveId);
    const items = await list();
    expect(items).toHaveLength(1);
    expect(items[0].actorCount).toBe(4);
    expect(items[0].actors.map((a) => a.username)).toEqual(['d', 'c', 'b']);
  });

  it('marcar como lidas zera o contador (inclusive no /auth/me)', async () => {
    await saves.toggleLike(fan.id, saveId);
    await users.follow(fan.id, 'dona', true);
    expect(await count()).toBe(2);
    expect((await auth.me(owner.id)).unreadNotifications).toBe(2);

    expect(await notifications.markAllRead(owner.id)).toEqual({ marked: 2 });
    expect(await count()).toBe(0);
    expect((await list()).every((i) => !i.unread)).toBe(true);
  });

  it('cada pessoa vê só as próprias notificações', async () => {
    await saves.toggleLike(fan.id, saveId);
    expect(await notifications.list(fan.id)).toHaveLength(0);
  });
});
