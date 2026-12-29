import type { NotificationItem } from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar, Empty } from '@/components/bits';
import { Icon } from '@/components/Icon';
import { MarkNotificationsRead } from '@/components/MarkNotificationsRead';
import { api } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { getViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Notificações', robots: { index: false, follow: false } };

export default async function NotificationsPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/notificacoes');
  const items = await api<NotificationItem[]>('/notifications');

  return (
    <div className="shell notif-page">
      <h1 className="page-title">Notificações</h1>
      <MarkNotificationsRead pending={items.some((i) => i.unread)} />
      {items.length === 0 ? (
        <Empty title="Nada por aqui ainda">Curtidas, respostas e novos seguidores aparecem aqui.</Empty>
      ) : (
        <ul className="notif-list">
          {items.map((n) => (
            <li key={n.id} className={n.unread ? 'notif unread' : 'notif'}>
              <Link href={href(n)} className="notif-link">
                <span className={`notif-icon notif-icon--${icon(n)}`} aria-hidden>
                  <Icon name={icon(n)} size={16} />
                </span>
                <span className="notif-body">
                  <span className="notif-faces" aria-hidden>
                    {n.actors.map((a) => (
                      <Avatar key={a.id} user={a} size={28} />
                    ))}
                  </span>
                  <span className="notif-text">
                    {sentence(n)} <time dateTime={n.createdAt}>{relativeTime(n.createdAt)}</time>
                  </span>
                  {n.excerpt && <span className="notif-excerpt">“{n.excerpt}”</span>}
                </span>
                {n.unread && <span className="sr-only">(nova)</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function icon(n: NotificationItem) {
  if (n.type === 'FOLLOW') return 'user' as const;
  if (n.type.endsWith('_LIKE')) return 'heart' as const;
  return 'chat' as const;
}

function href(n: NotificationItem) {
  const t = n.target;
  if (t.kind === 'review') return `/u/${t.owner}/reviews/${t.saveId}`;
  if (t.kind === 'checkpoint') return `/u/${t.owner}/checkpoints/${t.logId}`;
  return `/u/${n.actors[0].username}`;
}

/** "Ana", "Ana e Bruno", "Ana, Bruno e Carol", "Ana, Bruno e mais 3". */
function who(n: NotificationItem) {
  const [a, b, c] = n.actors.map((p) => <strong key={p.id}>{p.displayName}</strong>);
  if (n.actorCount === 1) return a;
  if (n.actorCount === 2) return <>{a} e {b}</>;
  if (n.actorCount === 3) return <>{a}, {b} e {c}</>;
  return <>{a}, {b} e mais {n.actorCount - 2}</>;
}

function sentence(n: NotificationItem) {
  const many = n.actorCount > 1;
  const game = n.target.kind === 'user' ? null : <strong>{n.target.game.title}</strong>;
  switch (n.type) {
    case 'REVIEW_LIKE':
      return <>{who(n)} {many ? 'curtiram' : 'curtiu'} sua review de {game}</>;
    case 'REVIEW_COMMENT':
      return <>{who(n)} {many ? 'responderam' : 'respondeu'} sua review de {game}</>;
    case 'CHECKPOINT_LIKE':
      return <>{who(n)} {many ? 'curtiram' : 'curtiu'} seu checkpoint em {game}</>;
    case 'CHECKPOINT_COMMENT':
      return <>{who(n)} {many ? 'responderam' : 'respondeu'} seu checkpoint em {game}</>;
    case 'REVIEW_REPLY':
      return <>{who(n)} também {many ? 'responderam' : 'respondeu'} na conversa da review de {game}</>;
    case 'CHECKPOINT_REPLY':
      return <>{who(n)} também {many ? 'responderam' : 'respondeu'} na conversa do checkpoint em {game}</>;
    case 'FOLLOW':
      return <>{who(n)} {many ? 'começaram' : 'começou'} a seguir você</>;
  }
}
