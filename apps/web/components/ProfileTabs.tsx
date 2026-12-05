'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './Icon';

export function ProfileTabs({ username, counts }: { username: string; counts: { reviews: number; lists: number } }) {
  const path = usePathname();
  const base = `/u/${username}`;
  const tabs: { href: string; label: string; icon: IconName }[] = [
    { href: base, label: 'Perfil', icon: 'user' },
    { href: `${base}/games`, label: 'Jogos', icon: 'gamepad' },
    { href: `${base}/diary`, label: 'Diário', icon: 'calendar' },
    { href: `${base}/reviews`, label: `Reviews · ${counts.reviews}`, icon: 'star' },
    { href: `${base}/lists`, label: `Listas · ${counts.lists}`, icon: 'list' },
  ];
  return (
    <nav className="tabs" aria-label="Seções do perfil">
      {tabs.map((t) => (
        // No celular: só o ícone nas abas inativas; ícone + nome na ativa (ver .tab-ico/.tab-label)
        <Link
          key={t.href}
          href={t.href}
          className={path === t.href ? 'on' : ''}
          aria-current={path === t.href ? 'page' : undefined}
          aria-label={t.label}
          title={t.label}
        >
          <Icon name={t.icon} size={16} className="tab-ico" />
          <span className="tab-label">{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
