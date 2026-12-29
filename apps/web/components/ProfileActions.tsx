'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { blockAction } from '@/app/actions';
import { FollowButton } from './FollowButton';
import { Icon } from './Icon';
import { ReportDialog } from './ReportDialog';

/**
 * Ações no perfil de outra pessoa: Seguir (ou Desbloquear, se você a bloqueou) e o menu ⋯ com
 * Bloquear/Desbloquear e Denunciar. Bloquear pede confirmação dentro do próprio menu.
 */
export function ProfileActions({
  userId,
  username,
  following,
  blocked,
}: {
  userId: string;
  username: string;
  following: boolean;
  blocked: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) {
      setConfirming(false);
      return;
    }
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

  // O painel abre alinhado à direita do ⋯; num celular, com o botão mais à esquerda, empurra para dentro da tela.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    el.style.transform = '';
    const { left, right } = el.getBoundingClientRect();
    const margin = 12;
    const shift = left < margin ? margin - left : right > window.innerWidth - margin ? window.innerWidth - margin - right : 0;
    if (shift) el.style.transform = `translateX(${shift}px)`;
  }, [open, confirming]);

  const setBlock = (block: boolean) =>
    start(async () => {
      setError(null);
      const res = await blockAction(username, block);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });

  return (
    <span className="profile-actions">
      {blocked ? (
        <button type="button" className="btn" disabled={pending} onClick={() => setBlock(false)}>
          Desbloquear
        </button>
      ) : (
        <FollowButton key={String(following)} username={username} initial={following} />
      )}
      <div className={`menu ${open ? 'open' : ''}`} ref={root}>
        <button
          ref={trigger}
          type="button"
          className="btn btn-icon"
          aria-label={`Mais ações para @${username}`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon name="more" size={18} />
        </button>
        {open && (
          <div ref={panel} className="menu-panel profile-menu" id={panelId} role="menu">
            {blocked ? (
              <button type="button" role="menuitem" disabled={pending} onClick={() => setBlock(false)}>
                Desbloquear @{username}
              </button>
            ) : confirming ? (
              <div className="block-confirm" role="group" aria-label="Confirmar bloqueio">
                <strong>Bloquear @{username}?</strong>
                <p>
                  Vocês deixam de se seguir e não podem curtir nem responder o conteúdo um do outro. As respostas e posts de um
                  somem para o outro. A pessoa não é avisada.
                </p>
                <div className="block-confirm-actions">
                  <button type="button" className="btn btn-sm" onClick={() => setConfirming(false)}>
                    Cancelar
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" disabled={pending} onClick={() => setBlock(true)}>
                    Bloquear
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" role="menuitem" className="menu-danger" onClick={() => setConfirming(true)}>
                Bloquear @{username}
              </button>
            )}
            {!confirming && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  setReporting(true);
                }}
              >
                Denunciar @{username}
              </button>
            )}
            {error && <p className="form-error">{error}</p>}
          </div>
        )}
      </div>
      <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="USER" targetId={userId} owner={username} />
    </span>
  );
}
