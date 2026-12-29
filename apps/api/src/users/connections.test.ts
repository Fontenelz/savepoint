import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { createUser, prisma, resetDb } from '../../test/db';
import { users } from '../../test/services';

type U = { id: string; username: string };

describe('seguidores e seguindo', () => {
  let ana: U;
  let bia: U;
  let caio: U;
  let duda: U;

  beforeEach(async () => {
    await resetDb();
    [ana, bia, caio, duda] = await Promise.all(['ana', 'bia', 'caio', 'duda'].map((username) => createUser({ username })));
    // bia e caio seguem a ana (caio por último); a ana segue a bia (mútuo) e a duda.
    const t = (s: number) => new Date(Date.UTC(2026, 11, 1, 0, 0, s));
    await prisma.follow.createMany({
      data: [
        { followerId: bia.id, followingId: ana.id, createdAt: t(1) },
        { followerId: caio.id, followingId: ana.id, createdAt: t(2) },
        { followerId: ana.id, followingId: bia.id, createdAt: t(3) },
        { followerId: ana.id, followingId: duda.id, createdAt: t(4) },
      ],
    });
  });

  it('lista seguidores do mais recente para o mais antigo', async () => {
    const res = await users.connections('ana', 'followers', 1);
    expect(res.total).toBe(2);
    expect(res.items.map((u) => u.username)).toEqual(['caio', 'bia']);
  });

  it('lista quem a pessoa segue', async () => {
    const res = await users.connections('ana', 'following', 1);
    expect(res.items.map((u) => u.username)).toEqual(['duda', 'bia']);
  });

  it('sem login, nenhuma relação com quem vê', async () => {
    const res = await users.connections('ana', 'followers', 1);
    expect(res.items.every((u) => !u.viewerFollows && !u.followsViewer)).toBe(true);
  });

  it('marca se quem vê segue a pessoa e se ela segue quem vê', async () => {
    // A ana vendo os próprios seguidores: segue a bia de volta, não o caio; os dois a seguem.
    const res = await users.connections('ana', 'followers', 1, ana.id);
    const by = Object.fromEntries(res.items.map((u) => [u.username, u]));
    expect(by.bia).toMatchObject({ viewerFollows: true, followsViewer: true });
    expect(by.caio).toMatchObject({ viewerFollows: false, followsViewer: true });

    // A duda vendo quem a ana segue: ela mesma aparece, e a ana a segue.
    const seen = await users.connections('ana', 'following', 1, duda.id);
    const me = seen.items.find((u) => u.username === 'duda');
    expect(me).toMatchObject({ viewerFollows: false, followsViewer: false });
  });

  it('não expõe dados privados', async () => {
    const res = await users.connections('ana', 'followers', 1);
    expect(Object.keys(res.items[0]!).sort()).toEqual(
      ['avatarHue', 'avatarUrl', 'bio', 'displayName', 'followsViewer', 'id', 'username', 'viewerFollows'].sort(),
    );
  });

  it('pagina de 30 em 30', async () => {
    const many = await Promise.all(Array.from({ length: 31 }, (_, i) => createUser({ username: `f${i}` })));
    await prisma.follow.createMany({ data: many.map((u) => ({ followerId: u.id, followingId: duda.id })) });
    const p1 = await users.connections('duda', 'followers', 1);
    const p2 = await users.connections('duda', 'followers', 2);
    expect([p1.items.length, p2.items.length, p1.total, p1.totalPages]).toEqual([30, 2, 32, 2]);
  });

  it('pessoa inexistente dá 404', async () => {
    await expect(users.connections('ninguem', 'followers', 1)).rejects.toBeInstanceOf(NotFoundException);
  });
});
