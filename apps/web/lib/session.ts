import 'server-only';
import type { Viewer } from '@savepoint/shared';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { TOKEN_COOKIE, api } from './api';

/** Usuário logado (memoizado por requisição). */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (!token) return null;
  try {
    return await api<Viewer>('/auth/me');
  } catch {
    return null;
  }
});

/**
 * @ que vem dentro do token (sem validar: só serve de palpite para adiantar buscas em paralelo com
 * `/auth/me`). Quem usa confere com `getViewer()` depois — o token pode ter um @ antigo.
 */
export async function tokenUsername(): Promise<string | null> {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  const payload = token?.split('.')[1];
  if (!payload) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { username?: unknown };
    return typeof data.username === 'string' ? data.username : null;
  } catch {
    return null;
  }
}

/**
 * Quem está logado + um dado que depende do @ dele, buscados em paralelo (sem esperar `/auth/me`
 * para só então pedir o resto). Se o @ do token não bater com o atual, busca de novo com o certo.
 */
export async function viewerWith<T>(load: (username: string) => Promise<T>, empty: T): Promise<[Viewer | null, T]> {
  const guess = await tokenUsername();
  const miss = Symbol('miss');
  const [viewer, guessed] = await Promise.all([getViewer(), guess ? load(guess).catch(() => miss) : miss]);
  if (!viewer) return [null, empty];
  if (guess === viewer.username && guessed !== miss) return [viewer, guessed as T];
  return [viewer, await load(viewer.username)];
}
