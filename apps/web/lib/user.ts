import type { UserSummary } from '@savepoint/shared';

/** Só o resumo público da pessoa (sem e-mail etc.) — o que pode ir para componentes cliente. */
export function toUserSummary<T extends UserSummary>(u: T | null): UserSummary | null {
  return u ? { id: u.id, username: u.username, displayName: u.displayName, avatarHue: u.avatarHue, avatarUrl: u.avatarUrl } : null;
}
