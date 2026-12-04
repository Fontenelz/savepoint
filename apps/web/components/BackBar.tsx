'use client';

import { useRouter } from 'next/navigation';
import { Icon } from './Icon';

/**
 * Barra do topo de uma página de item (estilo X): ← voltar + título.
 * Veio de outra página do site: volta para ela. Link direto (ex.: do WhatsApp): vai para `fallback`.
 */
export function BackBar({ title, fallback }: { title: string; fallback: string }) {
  const router = useRouter();

  function back() {
    const sameSite = document.referrer && new URL(document.referrer).origin === window.location.origin;
    if (sameSite && window.history.length > 1) router.back();
    else router.push(fallback);
  }

  return (
    <div className="back-bar">
      <button type="button" className="back-bar-btn" onClick={back} aria-label="Voltar">
        <Icon name="back" size={20} />
      </button>
      <h1>{title}</h1>
    </div>
  );
}
