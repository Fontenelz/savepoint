'use client';

import type { Viewer } from '@savepoint/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { logoutAction } from '@/app/actions';
import { Avatar } from './bits';
import { Icon } from './Icon';

/**
 * Menu do usuário no cabeçalho. Controlado pelo React (em vez de <details> nativo):
 * fecha ao clicar/tocar fora, com Esc e ao navegar para outra página — e o estado
 * nunca diverge do HTML do servidor (o que causava erro de hidratação).
 */
export function UserMenu({ viewer }: { viewer: Omit<Viewer, 'email'> }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const panelId = useId();

  // Fecha ao trocar de página
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const base = `/u/${viewer.username}`;

  return (
    <div className={`menu ${open ? 'open' : ''}`} ref={root}>
      <button
        ref={trigger}
        type="button"
        className="menu-trigger"
        aria-label={`Menu de ${viewer.displayName}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Avatar user={viewer} size={30} />
      </button>
      {open && (
        <div className="menu-panel" id={panelId} onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}>
          <Link href={base}>Perfil</Link>
          <Link href={`${base}/diary`}>Diário</Link>
          <Link href={`${base}/games?filter=BACKLOG`}>Backlog</Link>
          <Link href={`${base}/lists`}>Minhas listas</Link>
          <hr />
          <Link href="/lists/new">Nova lista</Link>
          <Link href="/games/new">Cadastrar jogo</Link>
          <Link href="/settings/steam" className={viewer.steamLinked ? 'menu-icon' : 'menu-icon menu-steam'}>
            <Icon name="gamepad" size={14} /> {viewer.steamLinked ? 'Steam' : 'Conectar Steam'}
          </Link>
          <Link href="/settings">Editar perfil</Link>
          <hr />
          <form action={logoutAction}>
            <button type="submit">
              Sair
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
