import { HttpStatus, UnauthorizedException } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { createUser, prisma, resetDb } from '../../test/db';
import { auth } from '../../test/services';

/** Limite de tentativas: 8 senhas erradas por conta a cada 15 minutos. */
describe('login com limite de tentativas', () => {
  beforeEach(async () => {
    await resetDb();
    await createUser({ username: 'ana', passwordHash: await hash('certa123', 4) });
  });

  const login = (password: string) => auth.login({ login: 'ana', password });
  const status = (p: Promise<unknown>) =>
    p.then(
      () => 200,
      (e: { getStatus?: () => number }) => e.getStatus?.() ?? 500,
    );

  it('entra com a senha certa e devolve um token', async () => {
    const res = await login('certa123');
    expect(res.user.username).toBe('ana');
    expect(res.token.split('.')).toHaveLength(3);
  });

  it('senha errada é 401', async () => {
    await expect(login('errada')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('depois de 8 erros, bloqueia até com a senha certa (429)', async () => {
    for (let i = 0; i < 8; i++) expect(await status(login('errada'))).toBe(HttpStatus.UNAUTHORIZED);
    expect(await status(login('certa123'))).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });

  it('acertar antes do limite zera a contagem', async () => {
    for (let i = 0; i < 7; i++) await status(login('errada'));
    await login('certa123');
    expect(await prisma.loginThrottle.count()).toBe(0);
    for (let i = 0; i < 7; i++) expect(await status(login('errada'))).toBe(HttpStatus.UNAUTHORIZED);
    expect(await status(login('certa123'))).toBe(200);
  });

  it('a janela de 15 minutos vence e libera de novo', async () => {
    for (let i = 0; i < 8; i++) await status(login('errada'));
    await prisma.loginThrottle.updateMany({ data: { windowStart: new Date(Date.now() - 16 * 60 * 1000) } });
    expect(await status(login('certa123'))).toBe(200);
  });

  it('conta só do Google (sem senha) responde igual a senha errada', async () => {
    await createUser({ username: 'google', passwordHash: null });
    await expect(auth.login({ login: 'google', password: 'qualquer' })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
