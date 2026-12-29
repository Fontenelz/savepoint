'use server';

import {
  createGameSchema,
  loginSchema,
  registerSchema,
  type AuthResponse,
  type ExternalGameResult,
  type FeedPage,
  type FeedTab,
  type GameDetail,
  type GameSummary,
  type LibraryEntryInput,
  type ListInput,
  type ReviewComment,
  type SteamImportInput,
  type SteamImportResult,
  type CheckpointInput,
  type CheckpointView,
  type SaveReviewInput,
  type ViewerSave,
  type UserGameState,
  type ReportReason,
  type ReportStatus,
  type ReportTarget,
} from '@savepoint/shared';
import { checkBotId } from 'botid/server';
import { revalidatePath, updateTag } from 'next/cache';
import { TAGS } from '@/lib/cached';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { TOKEN_COOKIE, api, errorMessage } from '@/lib/api';
import { safeNext, sessionCookie } from '@/lib/auth';
import { STEAM_PATH } from '@/lib/steam';

export type FormState = { error: string | null };
type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

async function startSession(auth: AuthResponse) {
  (await cookies()).set(TOKEN_COOKIE, auth.token, sessionCookie);
}

// ─── Auth ────────────────────────────────────────────────────────────────────

/** Vercel BotID (só funciona na Vercel; em dev sempre responde "humano"). Rotas em instrumentation-client.ts. */
const BOT_ERROR = 'Não foi possível confirmar que você é uma pessoa. Recarregue a página e tente de novo.';
async function isBot() {
  const { isBot } = await checkBotId();
  return isBot;
}

/**
 * Depois de mudar algo de um jogo: renova a página e o cache público dele (média, reviews, listas,
 * contagens). `updateTag` faz quem mudou já ver o resultado na próxima tela.
 */
function touchGame(slug: string) {
  revalidatePath(`/games/${slug}`);
  updateTag(TAGS.game(slug));
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  if (await isBot()) return { error: BOT_ERROR };
  const parsed = loginSchema.safeParse({ login: form.get('login'), password: form.get('password') });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const res = await run(() => api<AuthResponse>('/auth/login', { method: 'POST', json: parsed.data }));
  if (!res.ok) return { error: res.error };
  await startSession(res.data);
  redirect(safeNext(form.get('next')) ?? '/');
}

export async function registerAction(_: FormState, form: FormData): Promise<FormState> {
  if (await isBot()) return { error: BOT_ERROR };
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const res = await run(() => api<AuthResponse>('/auth/register', { method: 'POST', json: parsed.data }));
  if (!res.ok) return { error: res.error };
  await startSession(res.data);
  // Conta nova: sugere conectar a Steam antes de tudo (a página tem "Pular por agora").
  redirect(`${STEAM_PATH}?bemvindo=1`);
}

export async function logoutAction() {
  (await cookies()).delete(TOKEN_COOKIE);
  redirect('/');
}

// ─── Estante / diário ────────────────────────────────────────────────────────

export async function saveLibraryAction(gameId: string, slug: string, patch: LibraryEntryInput) {
  const res = await run(() => api<UserGameState>(`/library/${gameId}`, { method: 'PUT', json: patch }));
  touchGame(slug);
  return res;
}

export async function removeFromLibraryAction(gameId: string, slug: string) {
  const res = await run(() => api(`/library/${gameId}`, { method: 'DELETE' }));
  touchGame(slug);
  return res;
}

export async function toggleFavoriteAction(gameId: string, slug: string) {
  const res = await run(() => api<UserGameState>(`/library/${gameId}/favorite`, { method: 'POST' }));
  touchGame(slug);
  return res;
}

/** Grava o Top 4 inteiro, na ordem recebida (editor do perfil). */
export async function setFavoritesAction(gameIds: string[], username: string) {
  const res = await run(() => api<GameSummary[]>('/library/favorites', { method: 'PUT', json: { gameIds } }));
  if (res.ok) revalidatePath(`/u/${username}`);
  return res;
}

/** Novo checkpoint no save atual. */
export async function createLogAction(input: CheckpointInput, slug: string) {
  const res = await run(() => api<CheckpointView>('/logs', { method: 'POST', json: input }));
  touchGame(slug);
  return res;
}

/** Mostrar/esconder um checkpoint dos outros. */
export async function setCheckpointVisibilityAction(id: string, isPublic: boolean, path: string) {
  const res = await run(() => api<{ isPublic: boolean }>(`/logs/${id}`, { method: 'PATCH', json: { isPublic } }));
  revalidatePath(path);
  return res;
}

/** Rejogar: abre um save novo. */
export async function replayAction(gameId: string, slug: string) {
  const res = await run(() => api<ViewerSave>('/saves/replay', { method: 'POST', json: { gameId } }));
  touchGame(slug);
  return res;
}

/** Nota + review de um save fechado (ou "Sem fim"). */
export async function reviewSaveAction(saveId: string, input: SaveReviewInput, slug: string) {
  const res = await run(() => api<ViewerSave>(`/saves/${saveId}/review`, { method: 'PUT', json: input }));
  touchGame(slug);
  return res;
}

/** Dados para o registro rápido (botão "+ Registrar" do cabeçalho): jogo, plataformas e estado do usuário. */
export async function getLogContextAction(slug: string) {
  return run(async () => {
    const game = await api<GameDetail>(`/games/${encodeURIComponent(slug)}`);
    const { platformList, viewer, viewerSave, ...summary } = game;
    return { game: summary as GameSummary, platforms: platformList, state: viewer, save: viewerSave };
  });
}

export async function deleteLogAction(id: string, path: string) {
  const res = await run(() => api(`/logs/${id}`, { method: 'DELETE' }));
  revalidatePath(path);
  return res;
}

// Reviews são de saves: o id é o do save.
export async function toggleReviewLikeAction(saveId: string) {
  return run(() => api<{ liked: boolean; likeCount: number }>(`/saves/${saveId}/like`, { method: 'POST' }));
}

export async function getCommentsAction(saveId: string) {
  return run(() => api<ReviewComment[]>(`/saves/${saveId}/comments`));
}

export async function addCommentAction(saveId: string, body: string) {
  return run(() => api<ReviewComment>(`/saves/${saveId}/comments`, { method: 'POST', json: { body } }));
}

export async function deleteCommentAction(commentId: string) {
  return run(() => api(`/saves/comments/${commentId}`, { method: 'DELETE' }));
}

// Curtidas e respostas em checkpoints (mesmo formato das reviews).

export async function toggleCheckpointLikeAction(logId: string) {
  return run(() => api<{ liked: boolean; likeCount: number }>(`/logs/${logId}/like`, { method: 'POST' }));
}

export async function getCheckpointCommentsAction(logId: string) {
  return run(() => api<ReviewComment[]>(`/logs/${logId}/comments`));
}

export async function addCheckpointCommentAction(logId: string, body: string) {
  return run(() => api<ReviewComment>(`/logs/${logId}/comments`, { method: 'POST', json: { body } }));
}

/** Próxima página do feed (rolagem infinita). */
export async function loadFeedAction(tab: FeedTab, cursor: string) {
  return run(() => api<FeedPage>(`/feed?tab=${tab}&cursor=${encodeURIComponent(cursor)}`));
}

export async function deleteCheckpointCommentAction(commentId: string) {
  return run(() => api(`/logs/comments/${commentId}`, { method: 'DELETE' }));
}

// ─── Social ──────────────────────────────────────────────────────────────────

export async function followAction(username: string, follow: boolean) {
  const res = await run(() => api(`/users/${username}/follow`, { method: follow ? 'POST' : 'DELETE' }));
  revalidatePath(`/u/${username}`, 'layout');
  return res;
}

/** Bloquear/desbloquear: atualiza o perfil da pessoa, o seu (contadores) e a lista em Configurações. */
export async function blockAction(username: string, block: boolean) {
  const res = await run(() => api(`/users/${encodeURIComponent(username)}/block`, { method: block ? 'POST' : 'DELETE' }));
  revalidatePath(`/u/${username}`, 'layout');
  revalidatePath('/settings/blocks');
  revalidatePath('/feed');
  return res;
}

export async function reportAction(input: { targetType: ReportTarget; targetId: string; reason: ReportReason; details: string | null }) {
  return run(() => api('/reports', { method: 'POST', json: input }));
}

export async function setReportStatusAction(id: string, status: ReportStatus) {
  const res = await run(() => api(`/admin/reports/${encodeURIComponent(id)}`, { method: 'PATCH', json: { status } }));
  revalidatePath('/admin/denuncias');
  return res;
}

export async function updateProfileAction(_: FormState, form: FormData): Promise<FormState> {
  const res = await run(() =>
    api<{ username: string }>('/me', {
      method: 'PATCH',
      json: { displayName: form.get('displayName'), bio: form.get('bio') || null },
    }),
  );
  if (!res.ok) return { error: res.error };
  revalidatePath(`/u/${res.data.username}`, 'layout');
  redirect(`/u/${res.data.username}`);
}

// ─── Listas ──────────────────────────────────────────────────────────────────

export async function searchGamesAction(q: string): Promise<GameSummary[]> {
  if (q.trim().length < 1) return [];
  const res = await run(() => api<GameSummary[]>(`/games/search?q=${encodeURIComponent(q)}`));
  return res.ok ? res.data : [];
}

export async function saveListAction(id: string | null, input: ListInput) {
  const res = await run(() =>
    api<{ id: string }>(id ? `/lists/${id}` : '/lists', { method: id ? 'PUT' : 'POST', json: input }),
  );
  if (!res.ok) return res;
  revalidatePath(`/lists/${res.data.id}`);
  updateTag(TAGS.lists);
  updateTag(TAGS.list(res.data.id));
  redirect(`/lists/${res.data.id}`);
}

export async function deleteListAction(id: string, username: string) {
  const res = await run(() => api(`/lists/${id}`, { method: 'DELETE' }));
  if (!res.ok) return res;
  updateTag(TAGS.lists);
  redirect(`/u/${username}/lists`);
}

export async function addToListAction(listId: string, gameId: string, slug: string) {
  const res = await run(() =>
    api<{ added: boolean }>(`/lists/${listId}/items`, { method: 'POST', json: { gameId } }),
  );
  touchGame(slug);
  return res;
}

// ─── Catálogo ────────────────────────────────────────────────────────────────

export async function createGameAction(_: FormState, form: FormData): Promise<FormState> {
  if (await isBot()) return { error: BOT_ERROR };
  const num = (k: string) => (form.get(k) ? Number(form.get(k)) : null);
  const str = (k: string) => (String(form.get(k) ?? '').trim() || null);
  const parsed = createGameSchema.safeParse({
    title: form.get('title'),
    releaseYear: num('releaseYear'),
    developer: str('developer'),
    publisher: str('publisher'),
    summary: str('summary'),
    avgHours: num('avgHours'),
    coverUrl: str('coverUrl'),
    genreIds: form.getAll('genreIds'),
    platformIds: form.getAll('platformIds'),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const res = await run(() => api<GameSummary>('/games', { method: 'POST', json: parsed.data }));
  if (!res.ok) return { error: res.error };
  // Busca capa/banner automaticamente; se falhar, o jogo fica com a capa gerada.
  await run(() => api(`/catalog/games/${res.data.slug}/artwork`, { method: 'POST' }));
  updateTag(TAGS.games);
  redirect(`/games/${res.data.slug}`);
}

export async function searchExternalAction(q: string) {
  return run(() => api<ExternalGameResult[]>(`/catalog/search?q=${encodeURIComponent(q)}`));
}

export async function importExternalAction(externalId: string) {
  const res = await run(() => api<{ slug: string }>('/catalog/import', { method: 'POST', json: { externalId } }));
  if (!res.ok) return res;
  updateTag(TAGS.games);
  redirect(`/games/${res.data.slug}`);
}

// ─── Steam ───────────────────────────────────────────────────────────────────

export async function importSteamAction(items: SteamImportInput['items']) {
  return run(() => api<SteamImportResult>('/steam/import', { method: 'POST', json: { items } }));
}

export async function unlinkSteamAction() {
  const res = await run(() => api('/steam/link', { method: 'DELETE' }));
  revalidatePath('/settings/steam');
  return res;
}

// ─── Notificações ────────────────────────────────────────────────────────────

export async function markNotificationsReadAction() {
  await run(() => api('/notifications/read', { method: 'POST' }));
}
