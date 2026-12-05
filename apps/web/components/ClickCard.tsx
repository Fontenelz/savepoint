'use client';

import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';

/**
 * Moldura clicável dos posts (review e checkpoint), igual em todo o site: clique em área "vazia"
 * abre a página do item; links, botões e campos seguem normais.
 */
export function ClickCard({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();
  function open(e: MouseEvent) {
    const target = e.target as HTMLElement;
    if (target.closest('a, button, textarea, input, summary, details, form, [role="menu"]')) return;
    // Texto selecionado: a pessoa estava copiando, não clicando.
    if (window.getSelection()?.toString()) return;
    if (e.metaKey || e.ctrlKey) window.open(href, '_blank');
    else router.push(href);
  }
  return (
    <div className="post-card" onClick={open}>
      {children}
    </div>
  );
}
