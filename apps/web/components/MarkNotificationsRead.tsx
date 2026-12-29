'use client';

import { useEffect } from 'react';
import { markNotificationsReadAction } from '@/app/actions';

/**
 * Marca tudo como lido depois que a página aparece (e não durante a renderização no servidor:
 * um prefetch da página não pode "ler" as notificações por você). Não recarrega a página:
 * os itens novos continuam destacados nesta visita.
 */
export function MarkNotificationsRead({ pending }: { pending: boolean }) {
  useEffect(() => {
    if (pending) void markNotificationsReadAction();
  }, [pending]);
  return null;
}
