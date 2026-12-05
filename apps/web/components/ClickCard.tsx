'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';

/**
 * Moldura clicável dos posts (review e checkpoint), igual em todo o site: clique em área "vazia"
 * abre a página do item; links, botões e campos seguem normais.
 *
 * Pré-carregamento em dois níveis:
 * - o <Link> oculto faz o pré-carregamento padrão do Next quando o card aparece na tela — só até o
 *   esqueleto (`loading.tsx`), barato: o clique abre na hora enquanto os dados chegam;
 * - mouse em cima do card (intenção de clicar) pré-carrega a página inteira.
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
    <div className="post-card" onClick={open} onMouseEnter={() => router.prefetch(href)}>
      <Link href={href} className="sr-only" tabIndex={-1} aria-hidden>
        Abrir
      </Link>
      {children}
    </div>
  );
}
