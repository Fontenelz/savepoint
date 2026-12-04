'use client';

import { Icon } from './Icon';
import { useBack } from './NavHistory';

/**
 * Barra do topo de uma página de item (estilo X): ← voltar + título.
 * Veio de outra página do site: volta para ela. Link direto (ex.: do WhatsApp): vai para `fallback`.
 */
export function BackBar({ title, fallback }: { title: string; fallback: string }) {
  const back = useBack(fallback);

  return (
    <div className="back-bar">
      <button type="button" className="back-bar-btn" onClick={back} aria-label="Voltar">
        <Icon name="back" size={20} />
      </button>
      <h1>{title}</h1>
    </div>
  );
}
