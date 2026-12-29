import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, createUser, prisma, resetDb } from '../../test/db';
import { library, logs, notifications, saves } from '../../test/services';

type U = { id: string; username: string };

/** Respostas avisam quem já participou da conversa, além do dono. */
describe('avisos para quem participa da conversa', () => {
  let dona: U;
  let ana: U;
  let bia: U;
  let caio: U;
  let saveId: string;
  let logId: string;

  beforeEach(async () => {
    await resetDb();
    [dona, ana, bia, caio] = await Promise.all(['dona', 'ana', 'bia', 'caio'].map((username) => createUser({ username })));
    const gameId = (await createGame('Hades')).id;
    await library.upsert(dona.id, gameId, { status: 'PLAYING' });
    await library.upsert(dona.id, gameId, { status: 'COMPLETED' });
    saveId = (await prisma.save.findFirstOrThrow({ where: { userId: dona.id } })).id;
    await saves.review(dona.id, saveId, { rating: 9, review: 'Muito bom', spoiler: false, liked: false, official: true });
    logId = (await prisma.logEntry.findFirstOrThrow({ where: { saveId, kind: 'STARTED' } })).id;
  });

  const types = async (u: U) => (await notifications.list(u.id)).map((n) => n.type);

  it('quem já respondeu na review é avisado das próximas respostas', async () => {
    await saves.addComment(ana.id, saveId, 'Concordo!');
    await saves.addComment(bia.id, saveId, 'Eu também');

    const [item] = await notifications.list(ana.id);
    expect(item).toMatchObject({
      type: 'REVIEW_REPLY',
      excerpt: 'Eu também',
      target: { kind: 'review', saveId, owner: 'dona' },
    });
    expect(item!.actors[0]!.username).toBe('bia');
    // A dona recebe o aviso dela (resposta na sua review), não o de conversa.
    expect(await types(dona)).toEqual(['REVIEW_COMMENT']);
    // Quem respondeu agora não se avisa; quem nunca respondeu não recebe nada.
    expect(await types(bia)).toEqual([]);
    expect(await types(caio)).toEqual([]);
  });

  it('a dona respondendo avisa quem participa; várias respostas viram um grupo', async () => {
    await saves.addComment(ana.id, saveId, 'Primeiro');
    await saves.addComment(ana.id, saveId, 'De novo');
    await saves.addComment(dona.id, saveId, 'Valeu!');
    await saves.addComment(bia.id, saveId, 'Oi');

    const list = await notifications.list(ana.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ type: 'REVIEW_REPLY', actorCount: 2, excerpt: 'Oi' });
    expect(await notifications.unreadCount(ana.id)).toBe(2);
  });

  it('cada participante recebe um aviso só, mesmo tendo respondido várias vezes', async () => {
    await saves.addComment(ana.id, saveId, 'Um');
    await saves.addComment(ana.id, saveId, 'Dois');
    await saves.addComment(bia.id, saveId, 'Três');
    expect(await prisma.notification.count({ where: { userId: ana.id, type: 'REVIEW_REPLY' } })).toBe(1);
  });

  it('apagar a resposta apaga os avisos da conversa', async () => {
    await saves.addComment(ana.id, saveId, 'Primeiro');
    const c = await saves.addComment(bia.id, saveId, 'Apaga');
    expect(await notifications.unreadCount(ana.id)).toBe(1);
    await saves.removeComment(bia.id, c.id);
    expect(await notifications.unreadCount(ana.id)).toBe(0);
    expect(await types(ana)).toEqual([]);
  });

  it('apagar o texto da review apaga os avisos da conversa', async () => {
    await saves.addComment(ana.id, saveId, 'Primeiro');
    await saves.addComment(bia.id, saveId, 'Segundo');
    await saves.review(dona.id, saveId, { rating: 9, review: null, spoiler: false, liked: false, official: true });
    expect(await prisma.notification.count({ where: { type: 'REVIEW_REPLY' } })).toBe(0);
  });

  it('funciona também nos checkpoints', async () => {
    await logs.addComment(ana.id, logId, 'Boa!');
    await logs.addComment(bia.id, logId, 'Demais');
    const [item] = await notifications.list(ana.id);
    expect(item).toMatchObject({ type: 'CHECKPOINT_REPLY', target: { kind: 'checkpoint', logId, owner: 'dona' } });
    expect(await types(dona)).toEqual(['CHECKPOINT_COMMENT']);
  });

  it('checkpoint que virou privado: quem participava deixa de ver o aviso', async () => {
    await logs.addComment(ana.id, logId, 'Boa!');
    await logs.addComment(bia.id, logId, 'Demais');
    await prisma.logEntry.update({ where: { id: logId }, data: { isPublic: false } });
    expect(await notifications.list(ana.id)).toEqual([]);
    expect(await notifications.unreadCount(ana.id)).toBe(0);
    // A dona continua respondendo, mas ninguém mais é avisado.
    await logs.addComment(dona.id, logId, 'Só eu vejo');
    expect(await prisma.notification.count({ where: { type: 'CHECKPOINT_REPLY' } })).toBe(1);
  });
});
