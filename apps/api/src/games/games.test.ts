import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { JourneyService } from '../core/journey.service';
import { createGame, prisma, resetDb } from '../../test/db';
import { GamesService } from './games.service';

const games = new GamesService(prisma, new JourneyService(prisma));
const clip = { src: 'https://video.exemplo/hls_264_1_video.m3u8', start: 0.5, end: 18, letterbox: true };

describe('trecho do trailer no banner', () => {
  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  it('vem junto com o jogo; sem trecho, é null', async () => {
    const [com, sem] = [await createGame(), await createGame()];
    await prisma.bannerClip.create({ data: { gameId: com.id, ...clip } });

    expect((await games.detail(com.slug)).bannerClip).toEqual(clip);
    expect((await games.detail(sem.slug)).bannerClip).toBeNull();
  });

  it('o banco recusa fim antes do começo', async () => {
    const game = await createGame();
    await expect(prisma.bannerClip.create({ data: { gameId: game.id, ...clip, start: 20 } })).rejects.toThrow();
  });
});
