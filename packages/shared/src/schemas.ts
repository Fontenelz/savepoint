import { z } from 'zod';
import { GAME_SORTS, LIBRARY_FILTERS, MAX_FAVORITES, PLAY_STATUSES } from './enums';

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');
/** Data que não pode estar no futuro (1 dia de folga por causa de fusos horários). */
const pastDate = dateString.refine((d) => {
  const limit = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return d <= limit;
}, 'A data não pode estar no futuro');
/** Nota interna de 1 a 10 (= 0,5 a 5 estrelas). */
const rating = z.number().int().min(1).max(10);

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, 'De 3 a 20 caracteres: letras, números e _'),
  displayName: z.string().trim().min(1, 'Informe seu nome').max(40),
  email: z.string().trim().toLowerCase().email('E-mail inválido'),
  password: z.string().min(8, 'Mínimo de 8 caracteres').max(72),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(1, 'Informe usuário ou e-mail'),
  password: z.string().min(1, 'Informe a senha'),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Retorno do login com Google: o site repassa o código para a API trocar pelos dados da conta. */
export const googleAuthSchema = z.object({
  code: z.string().min(1).max(2000),
  redirectUri: z.string().url().max(500),
});
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;

export const libraryEntrySchema = z.object({
  status: z.enum(PLAY_STATUSES).nullable().optional(),
  rating: rating.nullable().optional(),
  liked: z.boolean().optional(),
  platformId: z.string().nullable().optional(),
  hoursPlayed: z.number().min(0).max(100000).nullable().optional(),
  startedAt: pastDate.nullable().optional(),
  finishedAt: pastDate.nullable().optional(),
});
export type LibraryEntryInput = z.infer<typeof libraryEntrySchema>;

/** Checkpoint do diário: sessão/anotação dentro do save atual. Sem nota nem review. */
export const checkpointSchema = z.object({
  gameId: z.string().min(1),
  playedOn: pastDate,
  platformId: z.string().nullable().optional(),
  /** Total de horas no jogo até aqui. */
  hours: z.number().min(0).max(100000).nullable().optional(),
  note: z.string().trim().max(4000).nullable().optional(),
  spoiler: z.boolean().default(false),
  isPublic: z.boolean().default(true),
});
export type CheckpointInput = z.input<typeof checkpointSchema>;

/** Avaliação de um save fechado (ou "Sem fim"): nota + review. */
export const saveReviewSchema = z.object({
  rating: rating.nullable(),
  review: z.string().trim().max(8000).nullable().optional(),
  spoiler: z.boolean().default(false),
  liked: z.boolean().default(false),
  /** Usar a nota deste save como a nota oficial do jogo (a que entra na média). */
  official: z.boolean().default(true),
});
export type SaveReviewInput = z.input<typeof saveReviewSchema>;

/** Rejogar: abre um save novo. */
export const replaySchema = z.object({ gameId: z.string().min(1) });

export const listSchema = z.object({
  title: z.string().trim().min(1, 'Dê um nome à lista').max(80),
  description: z.string().trim().max(1000).nullable().optional(),
  ranked: z.boolean().default(false),
  gameIds: z.array(z.string()).max(200).default([]),
});
export type ListInput = z.input<typeof listSchema>;

export const listAddItemSchema = z.object({ gameId: z.string().min(1) });

/** Top 4 completo, na ordem de exibição (substitui o atual). */
export const favoritesSchema = z.object({
  gameIds: z
    .array(z.string().min(1))
    .max(MAX_FAVORITES, `O Top ${MAX_FAVORITES} tem no máximo ${MAX_FAVORITES} jogos`)
    .refine((ids) => new Set(ids).size === ids.length, 'Um jogo não pode aparecer duas vezes'),
});
export type FavoritesInput = z.infer<typeof favoritesSchema>;

export const createGameSchema = z.object({
  title: z.string().trim().min(1, 'Informe o título').max(120),
  releaseYear: z.number().int().min(1950).max(2100).nullable().optional(),
  developer: z.string().trim().max(120).nullable().optional(),
  publisher: z.string().trim().max(120).nullable().optional(),
  summary: z.string().trim().max(2000).nullable().optional(),
  avgHours: z.number().min(0).max(10000).nullable().optional(),
  coverUrl: z.string().url('URL inválida').nullable().optional(),
  genreIds: z.array(z.string()).max(10).default([]),
  platformIds: z.array(z.string()).max(20).default([]),
});
export type CreateGameInput = z.input<typeof createGameSchema>;

export const gameQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  genre: z.string().optional(),
  platform: z.string().optional(),
  year: z.coerce.number().int().optional(),
  sort: z.enum(GAME_SORTS).default('popular'),
  page: z.coerce.number().int().min(1).default(1),
});
export type GameQuery = z.infer<typeof gameQuerySchema>;

export const libraryQuerySchema = z.object({
  filter: z.enum(LIBRARY_FILTERS).default('all'),
  page: z.coerce.number().int().min(1).default(1),
});
export type LibraryQuery = z.infer<typeof libraryQuerySchema>;

export const REPORT_TARGETS = ['USER', 'REVIEW', 'CHECKPOINT', 'REVIEW_COMMENT', 'CHECKPOINT_COMMENT'] as const;
export const REPORT_REASONS = ['SPAM', 'HARASSMENT', 'HATE', 'SEXUAL', 'SPOILER', 'OTHER'] as const;
export const REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;

export const reportSchema = z
  .object({
    targetType: z.enum(REPORT_TARGETS),
    targetId: z.string().min(1).max(40),
    reason: z.enum(REPORT_REASONS),
    details: z.string().trim().max(500).optional().nullable(),
  })
  // "Outro motivo" precisa de uma explicação.
  .refine((r) => r.reason !== 'OTHER' || (r.details?.length ?? 0) >= 5, {
    message: 'Conte em poucas palavras o que aconteceu.',
    path: ['details'],
  });
export type ReportInput = z.infer<typeof reportSchema>;

export const reportStatusSchema = z.object({ status: z.enum(REPORT_STATUSES) });

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
});

export const catalogSearchSchema = z.object({ q: z.string().trim().min(2).max(100) });
export const catalogImportSchema = z.object({ externalId: z.string().min(1) });

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(40),
  bio: z.string().trim().max(300).nullable().optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const commentSchema = z.object({
  body: z.string().trim().min(1, 'Escreva alguma coisa').max(2000),
});
export type CommentInput = z.infer<typeof commentSchema>;

export const gameIdsQuerySchema = z.object({
  ids: z
    .string()
    .transform((v) => v.split(',').map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(z.string()).max(100)),
});

// ─── Steam ───────────────────────────────────────────────────────────────────

/** Jogos importados por requisição (cada jogo novo baixa dados e imagens; cabe no limite da função). */
export const STEAM_IMPORT_BATCH = 5;

/** Parâmetros `openid.*` devolvidos pela Steam no retorno do login. */
export const steamLinkSchema = z.object({
  params: z.record(z.string().regex(/^openid\.[a-z_.]+$/), z.string().max(2000)),
});
export type SteamLinkInput = z.infer<typeof steamLinkSchema>;

export const steamImportSchema = z.object({
  items: z
    .array(
      z.object({
        appId: z.string().regex(/^\d{1,10}$/),
        /** Status para jogos novos na estante (null = só as horas). Não altera status já definido. */
        status: z.enum(PLAY_STATUSES).nullable(),
      }),
    )
    .min(1)
    .max(STEAM_IMPORT_BATCH),
});
export type SteamImportInput = z.infer<typeof steamImportSchema>;
