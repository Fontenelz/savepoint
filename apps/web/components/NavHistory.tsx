'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Quantas páginas do site a pessoa abriu nesta aba "para frente" (sem contar a primeira).
 * `document.referrer` não serve: ele só muda em carregamentos completos, não na navegação do
 * App Router. Contamos aqui: navegação normal soma 1, voltar/avançar do navegador (popstate)
 * subtrai 1. Na dúvida o número fica menor — o botão voltar prefere ficar no site.
 */
const KEY = 'sp:navDepth';

function depth() {
  try {
    return Number(sessionStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}

function setDepth(n: number) {
  try {
    sessionStorage.setItem(KEY, String(Math.max(0, n)));
  } catch {
    // sessionStorage indisponível (modo privado antigo): o voltar usa sempre o fallback
  }
}

/** Fica no layout raiz: acompanha as trocas de página. */
export function NavHistory() {
  const pathname = usePathname();
  const first = useRef(true);
  const popped = useRef(false);

  useEffect(() => {
    const onPop = () => (popped.current = true);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    // Primeira página da aba (ou recarregada): não conta.
    if (first.current) {
      first.current = false;
      return;
    }
    setDepth(depth() + (popped.current ? -1 : 1));
    popped.current = false;
  }, [pathname]);

  return null;
}

/** Voltar de verdade se a página anterior é do site; senão (link direto), ir para `fallback`. */
export function useBack(fallback: string) {
  const router = useRouter();
  return useCallback(() => {
    if (depth() > 0) router.back();
    else router.push(fallback);
  }, [router, fallback]);
}
