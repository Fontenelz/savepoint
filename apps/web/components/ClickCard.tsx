'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';

/**
 * Moldura clicável dos posts (review e checkpoint), igual em todo o site: clique em área "vazia"
 * abre a página do item; links, botões e campos seguem normais.
 * Como um <Link>, pré-carrega a página quando o card aparece na tela (o clique abre na hora,
 * com o esqueleto do `loading.tsx`, enquanto os dados chegam).
 */
export function ClickCard({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) return;
      router.prefetch(href);
      io.disconnect();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [router, href]);

  function open(e: MouseEvent) {
    const target = e.target as HTMLElement;
    if (target.closest('a, button, textarea, input, summary, details, form, [role="menu"]')) return;
    // Texto selecionado: a pessoa estava copiando, não clicando.
    if (window.getSelection()?.toString()) return;
    if (e.metaKey || e.ctrlKey) window.open(href, '_blank');
    else router.push(href);
  }

  return (
    <div ref={ref} className="post-card" onClick={open}>
      {children}
    </div>
  );
}
