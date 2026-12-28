'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';

/** Duração total do "acender em sequência" (5 estrelas × atraso + pulso), em ms. */
const BURST_MS = 5 * 55 + 380;

/**
 * Avaliação de 0,5 a 5 estrelas. Cada estrela tem duas áreas de clique (metade esquerda/direita).
 * `suggested`: nota pré-preenchida (ex.: sugerida pela Steam) mostrada apagada até o usuário escolher.
 */
export function StarInput({
  value,
  onChange,
  size = 26,
  disabled,
  suggested,
}: {
  value: number | null;
  suggested?: number | null;
  onChange: (v: number | null) => void;
  size?: number;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? suggested ?? 0;
  const isSuggested = !value && !hover && Boolean(suggested);
  // Ao dar nota, as estrelas acendem uma a uma. Alterna entre duas classes para reiniciar a
  // animação em cliques seguidos; some no fim, para o hover não disparar de novo.
  const [burst, setBurst] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const rate = (v: number | null) => {
    onChange(v);
    if (v === null) return;
    setBurst((b) => b + 1);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setBurst(0), BURST_MS);
  };

  return (
    <div
      className={`star-input ${hover ? 'preview' : ''} ${isSuggested ? 'is-suggested' : ''} ${burst ? (burst % 2 ? 'burst-a' : 'burst-b') : ''}`}
      style={{ fontSize: size }}
      onMouseLeave={() => setHover(null)}
      role="radiogroup"
      aria-label="Nota"
    >
      {value ? (
        <button type="button" className="clear" onClick={() => onChange(null)} aria-label="Remover nota" disabled={disabled}>
          ✕
        </button>
      ) : null}
      {[1, 2, 3, 4, 5].map((i) => {
        const full = shown >= i * 2;
        const half = !full && shown === i * 2 - 1;
        return (
          <span key={i} className={`glyph ${full ? 'full' : half ? 'half' : ''}`} style={{ '--i': i - 1 } as CSSProperties}>
            ★
            {[i * 2 - 1, i * 2].map((v, k) => (
              <button
                key={v}
                type="button"
                className="hit"
                style={{ left: k ? '50%' : 0 }}
                aria-label={`${v / 2} estrelas`}
                role="radio"
                aria-checked={value === v}
                disabled={disabled}
                onMouseEnter={() => setHover(v)}
                onFocus={() => setHover(v)}
                onBlur={() => setHover(null)}
                onClick={() => rate(value === v ? null : v)}
              />
            ))}
          </span>
        );
      })}
    </div>
  );
}
