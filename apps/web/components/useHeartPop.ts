'use client';

import { useState } from 'react';

/**
 * Pulso do coração ao curtir: só depois de um clique que curte (nunca ao carregar a página
 * ou ao reabrir a folha de ações). A classe sai sozinha no fim da animação.
 */
export function useHeartPop() {
  const [popping, setPopping] = useState(false);
  return {
    /** Chamar no clique, com o estado de antes do clique. */
    trigger: (wasLiked: boolean) => setPopping(!wasLiked),
    /** Classe para o ícone do coração. */
    className: popping ? 'heart-pop' : undefined,
    /** Para o botão: limpa a classe quando o pulso termina. */
    onAnimationEnd: () => setPopping(false),
  };
}
