import { ImageResponse } from 'next/og';
import { MARK } from '@/lib/brand';
import { C } from '@/lib/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Ícone para a tela inicial do iPhone/iPad (mesmo desenho do icon.svg, sem transparência). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ display: 'flex', width: '100%', height: '100%', background: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <svg width={150} height={150} viewBox="0 0 48 48">
          <path fill={C.text} d={MARK.saves} />
          <path fill={C.accent} d={MARK.checkpoint} />
        </svg>
      </div>
    ),
    { ...size, headers: { 'cache-control': 'public, max-age=86400, s-maxage=604800' } },
  );
}
