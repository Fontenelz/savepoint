'use client';

import {
  BookmarkSimple,
  BookOpenText,
  GameController,
  List,
  ListBullets,
  ListDashes,
  MagnifyingGlass,
  PencilSimple,
  PlusCircle,
  Pulse,
  SignOut,
  SteamLogo,
  Trophy,
  User,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import type { Viewer } from '@savepoint/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { logoutAction } from '@/app/actions';
import { Avatar } from './bits';
import { LogoFull } from './Logo';

type Item = { href: string; label: string; icon: PhosphorIcon };

/** Arrastar a gaveta mais que isto para a esquerda fecha. */
const SWIPE_CLOSE_PX = 70;

/**
 * Menu lateral do celular (≤760px), no estilo do app do X: a foto de perfil (ou ☰, sem login) abre
 * uma gaveta que desliza da esquerda. Fecha ao tocar fora, arrastar para a esquerda, Esc ou navegar.
 */
export function MobileDrawer({ viewer }: { viewer: Omit<Viewer, 'email'> | null }) {
  const [open, setOpen] = useState(false);
  const [dragX, setDragX] = useState(0);
  const drag = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const opener = trigger.current;
    const box = panel.current;
    box?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // Aberta, a gaveta é um modal: o Tab dá a volta nela em vez de ir para a página de trás.
      if (e.key === 'Tab' && box) {
        const items = box.querySelectorAll<HTMLElement>('a[href], button, input');
        const first = items[0];
        const last = items[items.length - 1];
        const current = document.activeElement;
        if (e.shiftKey ? current === first || current === box : current === last) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    // A página de trás não rola com a gaveta aberta.
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      html.style.overflow = prev;
      // Fechou (Esc, toque fora, arrasto ou navegação): o foco volta para quem abriu.
      opener?.focus({ preventScroll: true });
    };
  }, [open]);

  // Arrastar para a esquerda: a gaveta acompanha o dedo; passou do limite, fecha.
  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse') return;
    drag.current = { x: e.clientX, y: e.clientY, active: false };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    // Só vira arrasto se o gesto for mais horizontal que vertical (senão é rolagem da gaveta).
    if (!d.active && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - d.y)) d.active = true;
    if (d.active) setDragX(Math.min(0, dx));
  };
  const onPointerEnd = () => {
    if (drag.current?.active && dragX < -SWIPE_CLOSE_PX) setOpen(false);
    drag.current = null;
    setDragX(0);
  };

  const base = viewer ? `/u/${viewer.username}` : '';
  const sections: Item[][] = [
    ...(viewer
      ? [
          [
            { href: base, label: 'Perfil', icon: User },
            { href: `${base}/diary`, label: 'Diário', icon: BookOpenText },
            { href: `${base}/games?filter=BACKLOG`, label: 'Backlog', icon: BookmarkSimple },
            { href: `${base}/lists`, label: 'Minhas listas', icon: ListBullets },
            { href: '/feed', label: 'Feed', icon: Pulse },
          ],
        ]
      : []),
    [
      { href: '/games', label: 'Jogos', icon: GameController },
      { href: '/ranking', label: 'Ranking', icon: Trophy },
      { href: '/lists', label: 'Listas', icon: ListDashes },
    ],
    ...(viewer
      ? [
          [
            { href: '/lists/new', label: 'Nova lista', icon: PlusCircle },
            { href: '/games/new', label: 'Cadastrar jogo', icon: PlusCircle },
            { href: '/settings/steam', label: viewer.steamLinked ? 'Steam' : 'Conectar Steam', icon: SteamLogo },
            { href: '/settings', label: 'Editar perfil', icon: PencilSimple },
          ],
        ]
      : []),
  ];

  const isActive = (href: string) => {
    const path = href.split('?')[0];
    return pathname === path || (path !== base && pathname.startsWith(`${path}/`));
  };

  return (
    <div className={`drawer ${open ? 'open' : ''}`}>
      <button
        ref={trigger}
        type="button"
        className="drawer-trigger"
        aria-label="Abrir menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {viewer ? <Avatar user={viewer} size={32} /> : <List size={24} />}
      </button>

      <div className="drawer-backdrop" onClick={() => setOpen(false)} aria-hidden />

      <div
        ref={panel}
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
        inert={!open}
        style={dragX ? { transform: `translateX(${dragX}px)`, transition: 'none' } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {viewer ? (
          <Link href={base} className="drawer-profile" onClick={() => setOpen(false)}>
            <Avatar user={viewer} size={44} />
            <strong>{viewer.displayName}</strong>
            <span className="drawer-handle">@{viewer.username}</span>
            {viewer.counts && (
              <span className="drawer-counts">
                <span>
                  <b>{viewer.counts.following}</b> seguindo
                </span>
                <span>
                  <b>{viewer.counts.followers}</b> {viewer.counts.followers === 1 ? 'seguidor' : 'seguidores'}
                </span>
                <span>
                  <b>{viewer.counts.completed}</b> {viewer.counts.completed === 1 ? 'zerado' : 'zerados'}
                </span>
              </span>
            )}
          </Link>
        ) : (
          <div className="drawer-guest">
            <span className="logo" role="img" aria-label="Savepoint">
              <LogoFull />
            </span>
            <p>Seu diário de jogos.</p>
            <div className="drawer-guest-actions">
              <Link href="/register" className="btn btn-primary">
                Criar conta
              </Link>
              <Link href="/login" className="btn btn-ghost">
                Entrar
              </Link>
            </div>
          </div>
        )}

        <form action="/games" className="drawer-search" role="search">
          <MagnifyingGlass size={18} />
          <input name="q" placeholder="Buscar jogos…" aria-label="Buscar jogos" enterKeyHint="search" />
        </form>

        <nav aria-label="Principal">
          {sections.map((items, i) => (
            <div className="drawer-section" key={i}>
              {items.map(({ href, label, icon: Ico }) => {
                const active = isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                  >
                    <Ico size={22} weight={active ? 'fill' : 'regular'} />
                    {label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {viewer && (
          <form action={logoutAction} className="drawer-section drawer-logout">
            <button type="submit">
              <SignOut size={22} />
              Sair
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
