'use client';

import { useCallback, useState, type ImgHTMLAttributes, type ReactNode } from 'react';

/**
 * <img> que, se a imagem falhar (link fora do ar, armazenamento bloqueado), mostra `fallback` no
 * lugar — em vez do ícone de imagem quebrada. `wrapClassName` envolve a imagem num <div> com essa
 * classe (o fallback já traz o próprio invólucro).
 */
export function FallbackImg({
  fallback,
  wrapClassName,
  ...img
}: ImgHTMLAttributes<HTMLImageElement> & { fallback: ReactNode; wrapClassName?: string }) {
  const [failed, setFailed] = useState(false);
  // A imagem pode falhar antes da hidratação (onError não dispara): confere ao montar.
  const ref = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  const tag = <img {...img} ref={ref} onError={() => setFailed(true)} />;
  return wrapClassName ? <div className={wrapClassName}>{tag}</div> : tag;
}
