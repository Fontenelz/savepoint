import 'server-only';
import type { CatalogMeta, GameDetail, GameSummary, ListSummary, Paginated, RankingData } from '@savepoint/shared';
import { cacheLife, cacheTag } from 'next/cache';

const API_URL = process.env.API_URL ?? 'http://localhost:3333/api';

/**
 * Dados públicos em cache (Cache Components). A API é chamada **sem** o cookie de quem está vendo,
 * então o resultado é igual para todo mundo e pode entrar na casca estática da página (servida
 * pela CDN). Mutações que mudam esses dados chamam `updateTag`/`revalidateTag` com as tags abaixo.
 *
 * Se a API falhar, devolve null com vida de segundos: um erro passageiro (ou o build do CI, sem
 * API) não fica congelado na página.
 */
async function publicGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export const TAGS = {
  ranking: 'ranking',
  meta: 'meta',
  games: 'games',
  lists: 'lists',
  list: (id: string) => `list:${id}`,
  game: (slug: string) => `game:${slug}`,
} as const;

/** Ranking (avaliações da Steam): muda pouco. */
export async function cachedRanking() {
  'use cache';
  cacheTag(TAGS.ranking);
  const data = await publicGet<RankingData>('/ranking');
  if (data) cacheLife('hours');
  else cacheLife('seconds');
  return data;
}

/** Gêneros e plataformas do filtro do catálogo. */
export async function cachedMeta() {
  'use cache';
  cacheTag(TAGS.meta);
  const data = await publicGet<CatalogMeta>('/meta');
  if (data) cacheLife('days');
  else cacheLife('seconds');
  return data;
}

/** Página do catálogo (busca, filtros e ordem vêm na query). */
export async function cachedGames(query: string) {
  'use cache';
  cacheTag(TAGS.games);
  const data = await publicGet<Paginated<GameSummary>>(`/games?${query}`);
  if (data) cacheLife('minutes');
  else cacheLife('seconds');
  return data;
}

/** Listas públicas da comunidade. */
export async function cachedLists(page: string) {
  'use cache';
  cacheTag(TAGS.lists);
  const data = await publicGet<Paginated<ListSummary>>(`/lists?page=${encodeURIComponent(page)}`);
  if (data) cacheLife('minutes');
  else cacheLife('seconds');
  return data;
}

/**
 * Parte pública da página do jogo (`/games/:slug` sem login: estatísticas, reviews, listas,
 * parecidos). Jogo inexistente → null (a página dá 404); erro da API → exceção (não vai para o cache).
 */
export async function cachedGame(slug: string): Promise<GameDetail | null> {
  'use cache';
  cacheTag(TAGS.game(slug), TAGS.games);
  const res = await fetch(`${API_URL}/games/${encodeURIComponent(slug)}`);
  if (res.status === 404) {
    // Um jogo recém-cadastrado não pode ficar "inexistente" por muito tempo.
    cacheLife('seconds');
    return null;
  }
  if (!res.ok) throw new Error(`API /games/${slug}: ${res.status}`);
  cacheLife('minutes');
  return (await res.json()) as GameDetail;
}
