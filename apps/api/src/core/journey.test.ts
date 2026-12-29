import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, createUser, prisma, resetDb } from '../../test/db';
import { library, saves } from '../../test/services';
import { todayDate } from './journey.service';

/** Regras da jornada (saves e checkpoints) pelo caminho real: painel do jogo → LibraryService. */
describe('jornada do jogador', () => {
  let userId: string;
  let gameId: string;

  beforeEach(async () => {
    await resetDb();
    userId = (await createUser()).id;
    gameId = (await createGame()).id;
  });

  const savesOf = () => prisma.save.findMany({ where: { userId, gameId }, orderBy: { number: 'asc' } });
  const checkpoints = () => prisma.logEntry.findMany({ where: { userId, gameId }, orderBy: { createdAt: 'asc' } });

  it('"Quero jogar" não abre save', async () => {
    const state = await library.upsert(userId, gameId, { status: 'BACKLOG' });
    expect(state.status).toBe('BACKLOG');
    expect(await savesOf()).toHaveLength(0);
  });

  it('"Jogando" abre o Save 1 com checkpoint de início hoje', async () => {
    const state = await library.upsert(userId, gameId, { status: 'PLAYING' });
    const [save] = await savesOf();
    expect(save).toMatchObject({ number: 1, status: 'PLAYING', endedAt: null });
    expect(save.startedAt).toEqual(todayDate());
    expect((await checkpoints()).map((c) => c.kind)).toEqual(['STARTED']);
    expect(state.save?.number).toBe(1);
  });

  it('zerar fecha o save, registra o fechamento e a data de término', async () => {
    await library.upsert(userId, gameId, { status: 'PLAYING' });
    const state = await library.upsert(userId, gameId, { status: 'COMPLETED' });
    const [save] = await savesOf();
    expect(save).toMatchObject({ number: 1, status: 'COMPLETED' });
    expect(save.endedAt).toEqual(todayDate());
    expect((await checkpoints()).map((c) => c.kind)).toEqual(['STARTED', 'CLOSED']);
    expect(state.finishedAt).toBeTruthy();
  });

  it('marcar como zerado sem save cria o Save 1 já fechado', async () => {
    await library.upsert(userId, gameId, { status: 'COMPLETED' });
    const all = await savesOf();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ number: 1, status: 'COMPLETED', startedAt: null });
    expect((await checkpoints()).map((c) => c.kind)).toEqual(['CLOSED']);
  });

  it('fechado → "Jogando" reabre o MESMO save e apaga o checkpoint de fechamento', async () => {
    await library.upsert(userId, gameId, { status: 'PLAYING' });
    await library.upsert(userId, gameId, { status: 'DROPPED' });
    await library.upsert(userId, gameId, { status: 'PLAYING' });
    const all = await savesOf();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ number: 1, status: 'PLAYING', endedAt: null });
    expect((await checkpoints()).map((c) => c.kind)).toEqual(['STARTED']);
  });

  it('não aceita nota com o save aberto', async () => {
    await library.upsert(userId, gameId, { status: 'PLAYING' });
    await expect(library.upsert(userId, gameId, { rating: 8 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('"Sem fim" pode ser avaliado sem fechar', async () => {
    const state = await library.upsert(userId, gameId, { status: 'ENDLESS', rating: 7 });
    expect(state.rating).toBe(7);
    expect((await savesOf())[0]).toMatchObject({ status: 'ENDLESS', rating: 7 });
  });

  it('nota com o save fechado vale para a estante e para o save', async () => {
    await library.upsert(userId, gameId, { status: 'PLAYING' });
    const state = await library.upsert(userId, gameId, { status: 'COMPLETED', rating: 9 });
    expect(state.rating).toBe(9);
    expect((await savesOf())[0].rating).toBe(9);
  });

  it('apagar a nota é sempre permitido', async () => {
    await library.upsert(userId, gameId, { status: 'COMPLETED', rating: 6 });
    await library.upsert(userId, gameId, { status: 'PLAYING' });
    const state = await library.upsert(userId, gameId, { rating: null });
    expect(state.rating).toBeNull();
  });

  describe('rejogar', () => {
    it('só com o save atual fechado', async () => {
      await library.upsert(userId, gameId, { status: 'PLAYING' });
      await expect(saves.replay(userId, gameId)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('abre o Save 2 e a estante volta para "Jogando"', async () => {
      await library.upsert(userId, gameId, { status: 'COMPLETED', rating: 8 });
      const viewer = await saves.replay(userId, gameId);
      expect(viewer).toMatchObject({ number: 2, status: 'PLAYING' });
      expect((await savesOf()).map((s) => [s.number, s.status])).toEqual([
        [1, 'COMPLETED'],
        [2, 'PLAYING'],
      ]);
      const entry = await prisma.userGame.findUniqueOrThrow({ where: { userId_gameId: { userId, gameId } } });
      expect(entry).toMatchObject({ status: 'PLAYING', finishedAt: null, rating: 8 });
    });
  });

  describe('review de um save', () => {
    async function secondSaveClosed() {
      await library.upsert(userId, gameId, { status: 'COMPLETED', rating: 8 });
      await saves.replay(userId, gameId);
      await library.upsert(userId, gameId, { status: 'COMPLETED' });
      return (await savesOf())[1].id;
    }

    it('sem "oficial", a nota do save novo não substitui a da estante', async () => {
      const saveId = await secondSaveClosed();
      await saves.review(userId, saveId, { rating: 4, review: 'Pior na segunda vez', spoiler: false, liked: false, official: false });
      const entry = await prisma.userGame.findUniqueOrThrow({ where: { userId_gameId: { userId, gameId } } });
      expect(entry.rating).toBe(8);
      expect((await savesOf())[1]).toMatchObject({ rating: 4, review: 'Pior na segunda vez' });
    });

    it('com "oficial", substitui a nota da estante', async () => {
      const saveId = await secondSaveClosed();
      await saves.review(userId, saveId, { rating: 10, review: '', spoiler: false, liked: false, official: true });
      const entry = await prisma.userGame.findUniqueOrThrow({ where: { userId_gameId: { userId, gameId } } });
      expect(entry.rating).toBe(10);
      // Review vazia não é publicada.
      expect((await savesOf())[1]).toMatchObject({ review: null, reviewedAt: null });
    });

    it('não deixa avaliar o save de outra pessoa', async () => {
      const saveId = await secondSaveClosed();
      const other = await createUser();
      await expect(saves.review(other.id, saveId, { rating: 2, spoiler: false, liked: false, official: false })).rejects.toThrow();
    });
  });
});
