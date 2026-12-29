import { BadRequestException, HttpStatus } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, createUser, prisma, resetDb } from '../../test/db';
import { library, logs, saves, users } from '../../test/services';
import { LIMITS } from './rate-limit.service';

const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: { getStatus?: () => number }) => e.getStatus?.() ?? 500,
  );

describe('regras sociais', () => {
  let owner: { id: string; username: string };
  let fan: { id: string; username: string };
  let saveId: string;
  let logId: string;

  beforeEach(async () => {
    await resetDb();
    owner = await createUser({ username: 'dona' });
    fan = await createUser({ username: 'fa' });
    const gameId = (await createGame('Celeste')).id;
    await library.upsert(owner.id, gameId, { status: 'PLAYING' });
    await library.upsert(owner.id, gameId, { status: 'COMPLETED' });
    saveId = (await prisma.save.findFirstOrThrow({ where: { userId: owner.id } })).id;
    await saves.review(owner.id, saveId, { rating: 8, review: 'Ótimo', spoiler: false, liked: false, official: true });
    logId = (await prisma.logEntry.findFirstOrThrow({ where: { saveId, kind: 'STARTED' } })).id;
  });

  describe('curtir o próprio conteúdo', () => {
    it('não pode curtir a própria review', async () => {
      await expect(saves.toggleLike(owner.id, saveId)).rejects.toBeInstanceOf(BadRequestException);
      expect(await prisma.reviewLike.count()).toBe(0);
    });

    it('não pode curtir o próprio checkpoint', async () => {
      await expect(logs.toggleLike(owner.id, logId)).rejects.toBeInstanceOf(BadRequestException);
      expect(await prisma.checkpointLike.count()).toBe(0);
    });
  });

  describe('apagar o texto da review', () => {
    it('leva junto curtidas, respostas e avisos; publicar de novo começa do zero', async () => {
      await saves.toggleLike(fan.id, saveId);
      await saves.addComment(fan.id, saveId, 'Boa!');
      expect(await prisma.notification.count()).toBe(2);

      await saves.review(owner.id, saveId, { rating: 8, review: '', spoiler: false, liked: false, official: true });
      expect(await prisma.reviewLike.count()).toBe(0);
      expect(await prisma.reviewComment.count()).toBe(0);
      expect(await prisma.notification.count()).toBe(0);

      await saves.review(owner.id, saveId, { rating: 8, review: 'Escrevi de novo', spoiler: false, liked: false, official: true });
      expect((await saves.get(saveId, fan.id)).likeCount).toBe(0);
    });

    it('editar o texto (sem apagar) mantém curtidas e respostas', async () => {
      await saves.toggleLike(fan.id, saveId);
      await saves.addComment(fan.id, saveId, 'Boa!');
      await saves.review(owner.id, saveId, { rating: 8, review: 'Ótimo, editado', spoiler: false, liked: false, official: true });
      expect(await prisma.reviewLike.count()).toBe(1);
      expect(await prisma.reviewComment.count()).toBe(1);
    });
  });

  describe('limite de frequência', () => {
    it(`respostas: ${LIMITS.comment.max} seguidas passam, a próxima é 429`, async () => {
      for (let i = 0; i < LIMITS.comment.max; i++) await saves.addComment(fan.id, saveId, `r${i}`);
      expect(await status(saves.addComment(fan.id, saveId, 'mais uma'))).toBe(HttpStatus.TOO_MANY_REQUESTS);
      // Respostas em checkpoint contam no mesmo limite.
      expect(await status(logs.addComment(fan.id, logId, 'e aqui'))).toBe(HttpStatus.TOO_MANY_REQUESTS);
    });

    it('a janela vence e libera de novo', async () => {
      for (let i = 0; i < LIMITS.comment.max; i++) await saves.addComment(fan.id, saveId, `r${i}`);
      await prisma.rateLimit.updateMany({ data: { windowStart: new Date(Date.now() - LIMITS.comment.windowMs - 1000) } });
      expect(await status(saves.addComment(fan.id, saveId, 'depois'))).toBe(200);
    });

    it('o limite é por pessoa', async () => {
      for (let i = 0; i < LIMITS.comment.max; i++) await saves.addComment(fan.id, saveId, `r${i}`);
      const other = await createUser();
      expect(await status(saves.addComment(other.id, saveId, 'eu posso'))).toBe(200);
    });

    it(`seguir/deixar de seguir: ${LIMITS.follow.max} por janela`, async () => {
      for (let i = 0; i < LIMITS.follow.max; i++) await users.follow(fan.id, 'dona', i % 2 === 0);
      expect(await status(users.follow(fan.id, 'dona', true))).toBe(HttpStatus.TOO_MANY_REQUESTS);
    });

    it('curtidas simultâneas não escapam do limite', async () => {
      await prisma.rateLimit.create({ data: { key: `like:${fan.id}`, count: LIMITS.like.max - 1, windowStart: new Date() } });
      const results = await Promise.all([saves.toggleLike(fan.id, saveId), logs.toggleLike(fan.id, logId)].map(status));
      expect(results.sort()).toEqual([200, HttpStatus.TOO_MANY_REQUESTS]);
    });
  });
});
