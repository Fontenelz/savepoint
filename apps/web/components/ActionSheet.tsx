'use client';

import { animate, type AnimationPlaybackControls } from 'motion';
import { useEffect, useRef, type ReactNode } from 'react';

/** Volta a folha ao lugar pelo próprio Motion (ele guarda o último y e o reaplicaria). */
const resetY = (d: HTMLElement) => animate(d, { y: 0 }, { duration: 0 });
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Folha de ações que sobe da parte de baixo da tela (estilo app): título, um cartão com as
 * opções e o botão "Concluído". Usa <dialog> modal: Esc fecha e o foco fica preso nela.
 * Tocar fora (no fundo desfocado) também fecha.
 *
 * Abrir: mola em CSS (.sheet[open]). Fechar: mola com Motion — a folha dá um pequeno impulso
 * para cima e desce; só depois o <dialog> fecha de verdade.
 */
export function ActionSheet({
  open,
  onClose,
  title,
  sub,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closing = useRef<AnimationPlaybackControls | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;

    if (open) {
      // Reaberta no meio da saída: interrompe e volta ao lugar.
      if (closing.current) {
        closing.current.stop();
        closing.current = null;
        d.classList.remove('closing');
        resetY(d);
      }
      if (!d.open) {
        d.showModal();
        // Foco na própria folha, não no primeiro botão (que apareceria destacado ao abrir).
        d.focus();
      }
      return;
    }

    if (!d.open || closing.current) return;
    if (prefersReducedMotion()) {
      d.close();
      return;
    }
    // O fundo some junto (transição de opacidade em .sheet.closing::backdrop).
    d.classList.add('closing');
    const run = async () => {
      // Impulso curto para cima…
      closing.current = animate(d, { y: -14 }, { type: 'spring', visualDuration: 0.12, bounce: 0 });
      await closing.current.finished;
      if (!closing.current) return; // reaberta no meio
      // …e desce com mola até sair da tela.
      closing.current = animate(d, { y: d.offsetHeight + 24 }, { type: 'spring', visualDuration: 0.3, bounce: 0.25, restDelta: 4, restSpeed: 40 });
      await closing.current.finished;
      if (!closing.current) return;
      closing.current = null;
      d.close();
      d.classList.remove('closing');
      resetY(d);
    };
    void run();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      tabIndex={-1}
      aria-labelledby="sheet-title"
      // Esc: em vez de o navegador fechar na hora, pede para fechar com a animação. O keydown
      // vem antes do "cancel" (que o Chrome nem sempre deixa cancelar); onCancel fica de reserva.
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-head">
        <strong id="sheet-title">{title}</strong>
        {sub && <span>{sub}</span>}
      </div>
      <div className="sheet-card">{children}</div>
      <button type="button" className="sheet-done" onClick={onClose}>
        Concluído
      </button>
    </dialog>
  );
}
