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

/** Página carregada do zero por recarregar (F5) ou pelo voltar/avançar: o histórico da aba continua valendo. */
function continuesHistory() {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === 'reload' || nav?.type === 'back_forward';
}

/** Fica no layout raiz: acompanha as trocas de página. */
export function NavHistory() {
  const pathname = usePathname();
  // Último caminho já contado: a primeira página não conta, e o mesmo caminho não conta duas vezes
  // (o React roda efeitos em dobro no modo estrito do dev).
  const counted = useRef<string | null>(null);
  // URL do último voltar/avançar do navegador. Guardar a URL (e não só "houve popstate") evita
  // contar errado quando o popstate não troca de página (ex.: só a ?query mudou): sem isso, a
  // próxima navegação normal seria tomada como "voltar" e subtrairia em vez de somar.
  const poppedTo = useRef<string | null>(null);

  useEffect(() => {
    const onPop = () => (poppedTo.current = location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (counted.current === pathname) return;
    if (counted.current === null) {
      counted.current = pathname;
      // Entrada nova no site (link direto, aba nova — que herda o sessionStorage da aba de origem):
      // não há página anterior do site. Recarregar ou voltar para cá mantém a contagem.
      if (!continuesHistory()) setDepth(0);
      return;
    }
    counted.current = pathname;
    const popped = poppedTo.current === pathname;
    poppedTo.current = null;
    setDepth(depth() + (popped ? -1 : 1));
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
