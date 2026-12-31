import { LOGO, MARK } from '@/lib/brand';

/** Logo completo (símbolo + nome). Decorativo: quem usa dá o nome acessível. */
export function LogoFull({ height = 26 }: { height?: number }) {
  return (
    <svg width={(height * LOGO.width) / LOGO.height} height={height} viewBox={`0 0 ${LOGO.width} ${LOGO.height}`} aria-hidden>
      <g transform={LOGO.markTransform}>
        <path fill="var(--text)" d={MARK.saves} />
        <path fill="var(--accent)" d={MARK.checkpoint} />
      </g>
      <g transform={LOGO.wordTransform}>
        <path fill="var(--text)" d={LOGO.word} />
        <path fill="var(--accent)" d={LOGO.dot} />
      </g>
    </svg>
  );
}
