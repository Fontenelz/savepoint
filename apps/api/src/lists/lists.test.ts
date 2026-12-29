import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, createUser, resetDb } from '../../test/db';
import { lists } from '../../test/services';

describe('listas', () => {
  let owner: string;
  let games: string[];

  beforeEach(async () => {
    await resetDb();
    owner = (await createUser()).id;
    games = await Promise.all(['A', 'B', 'C'].map(async (t) => (await createGame(`Jogo ${t}`)).id));
  });

  const input = (gameIds: string[], ranked = true) => ({ title: 'Minha lista', description: null, ranked, gameIds });
  const order = async (id: string) => (await lists.get(id)).items.map((i) => [i.position, i.game.id]);

  it('cria na ordem enviada e ignora jogos repetidos', async () => {
    const { id } = await lists.create(owner, input([games[2], games[0], games[2]]));
    expect(await order(id)).toEqual([
      [1, games[2]],
      [2, games[0]],
    ]);
  });

  it('reordenar reescreve as posições', async () => {
    const { id } = await lists.create(owner, input(games));
    await lists.update(owner, id, input([games[1], games[2], games[0]]));
    expect(await order(id)).toEqual([
      [1, games[1]],
      [2, games[2]],
      [3, games[0]],
    ]);
  });

  it('adicionar põe no fim e não duplica', async () => {
    const { id } = await lists.create(owner, input([games[0]]));
    expect(await lists.addItem(owner, id, games[1])).toMatchObject({ added: true });
    expect(await lists.addItem(owner, id, games[1])).toMatchObject({ added: false });
    expect(await order(id)).toEqual([
      [1, games[0]],
      [2, games[1]],
    ]);
  });

  it('recusa jogo que não existe no catálogo', async () => {
    await expect(lists.create(owner, input(['nao-existe']))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('só a dona edita ou apaga', async () => {
    const { id } = await lists.create(owner, input(games));
    const other = (await createUser()).id;
    await expect(lists.update(other, id, input([]))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(lists.remove(other, id)).rejects.toBeInstanceOf(ForbiddenException);
    await lists.remove(owner, id);
    await expect(lists.get(id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('isOwner só para a dona', async () => {
    const { id } = await lists.create(owner, input(games));
    expect((await lists.get(id, owner)).isOwner).toBe(true);
    expect((await lists.get(id, 'outra')).isOwner).toBe(false);
  });
});
