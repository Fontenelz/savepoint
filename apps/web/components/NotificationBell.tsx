'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './Icon';

/**
 * Sino do cabeçalho. O número vem do /auth/me (renderizado a cada página); na própria página de
 * notificações o contador some, porque abrir a página marca tudo como lido.
 */
export function NotificationBell({ unread }: { unread: number }) {
  const here = usePathname() === '/notificacoes';
  const count = here ? 0 : unread;
  const label = count ? `Notificações: ${count} ${count === 1 ? 'nova' : 'novas'}` : 'Notificações';
  return (
    <Link href="/notificacoes" className="btn btn-sm notif-bell" aria-label={label} aria-current={here ? 'page' : undefined}>
      <Icon name="bell" size={18} />
      {count > 0 && (
        <span className="notif-badge" aria-hidden>
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
