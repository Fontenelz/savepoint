import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ListDetail } from '@savepoint/shared';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { C, GradientLine, Logo, OG_CACHE } from './og';
import { absoluteMediaUrl, publicApi } from './public-api';
import { SITE_URL } from './site';

/**
 * Imagens de uma lista, estilo "coleção": a grade de capas é a imagem, cada capa com o nome
 * embaixo e uma etiqueta no canto (#posição na lista ranqueada, ano de lançamento na livre).
 * Três formatos: prévia de link (1200×630), horizontal (1920×1080) e Stories (1080×1920).
 * Sai em JPEG: com uma dúzia de fotos o PNG passa de 2 MB e o WhatsApp descarta prévias pesadas.
 */

export type ListFormat = 'og' | 'wide' | 'story';

type Layout = {
  width: number;
  height: number;
  /** Margens da área útil (Stories: o app cobre ~260 px em cima e embaixo). */
  pad: { top: number; side: number; bottom: number };
  /** Máximo de capas; passando disso, a última vaga vira "+N jogos". */
  max: number;
  center: boolean;
  scale: number;
};

const LAYOUTS: Record<ListFormat, Layout> = {
  og: { width: 1200, height: 630, pad: { top: 34, side: 40, bottom: 30 }, max: 14, center: false, scale: 0.62 },
  wide: { width: 1920, height: 1080, pad: { top: 56, side: 56, bottom: 44 }, max: 14, center: false, scale: 1 },
  story: { width: 1080, height: 1920, pad: { top: 190, side: 52, bottom: 170 }, max: 15, center: true, scale: 1 },
};

/** Fontes do site (OFL, em assets/fonts): títulos em Bricolage Grotesque, etiquetas em Big Shoulders. */
let fontsP: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: 'normal' }[]> | null = null;
function fonts() {
  const dir = join(process.cwd(), 'assets/fonts');
  fontsP ??= Promise.all([
    readFile(join(dir, 'BricolageGrotesque-Regular.ttf')).then((data) => ({ name: 'Bricolage', data, weight: 400 as const, style: 'normal' as const })),
    readFile(join(dir, 'BricolageGrotesque-Bold.ttf')).then((data) => ({ name: 'Bricolage', data, weight: 700 as const, style: 'normal' as const })),
    readFile(join(dir, 'BigShoulders-Bold.ttf')).then((data) => ({ name: 'BigShoulders', data, weight: 700 as const, style: 'normal' as const })),
  ]).catch((e) => {
    fontsP = null;
    throw e;
  });
  return fontsP;
}

/** Lista vista por qualquer pessoa (sem cookie): lista privada não gera imagem. */
export function loadList(id: string) {
  return publicApi<ListDetail>(`/lists/${encodeURIComponent(id)}`);
}

/** Capa reduzida ao tamanho em que vai aparecer: deixa o gerador leve mesmo com 16 fotos. */
async function loadCover(url: string | null | undefined, width: number): Promise<string | null> {
  const abs = absoluteMediaUrl(url);
  if (!abs) return null;
  try {
    const res = await fetch(abs, { signal: AbortSignal.timeout(5000), cache: 'no-store' });
    if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('image/')) return null;
    const out = await sharp(Buffer.from(await res.arrayBuffer()))
      .resize(Math.round(width * 1.5), Math.round(width * 2), { fit: 'cover', position: 'attention' })
      .jpeg({ quality: 82 })
      .toBuffer();
    return `data:image/jpeg;base64,${out.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Escolhe o número de colunas que deixa as capas maiores cabendo na área.
 * Cartão = capa 3:4 + faixa do nome (2 linhas).
 */
function fitGrid(n: number, w: number, h: number, gap: number, nameH: (cw: number) => number) {
  let best = { cols: 1, cw: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    let cw = Math.floor((w - gap * (cols - 1)) / cols);
    // Reduz até a altura caber.
    while (cw > 20 && rows * (cw * (4 / 3) + nameH(cw)) + gap * (rows - 1) > h) cw -= 2;
    if (cw > best.cw) best = { cols, cw };
  }
  return best;
}

export async function listImage(list: ListDetail | null, format: ListFormat) {
  const L = LAYOUTS[format];
  const s = L.scale;
  const all = list?.items ?? [];
  const overflow = all.length > L.max;
  const shown = overflow ? all.slice(0, L.max - 1) : all;
  const slots = shown.length + (overflow ? 1 : 0);
  const rest = all.length - shown.length;

  const title = list?.title ?? 'Lista não encontrada';
  const titleSize = Math.round((format === 'story' ? (title.length > 22 ? 64 : 80) : title.length > 40 ? 60 : 76) * s);
  // Story: título em até 2 linhas (~20 caracteres por linha no tamanho 64).
  const titleLines = format === 'story' && title.length > 20 ? 2 : 1;
  const headerH = Math.round(30 * s + 10 * s + titleSize * 1.08 * titleLines + 12 * s + 40 * s);
  const footerH = Math.round(format === 'story' ? 120 : 56 * s);
  const gap = Math.round((format === 'story' ? 18 : 22) * s);
  const sectionGap = Math.round(30 * s);

  const areaW = L.width - L.pad.side * 2;
  const areaH = L.height - L.pad.top - L.pad.bottom - headerH - footerH - sectionGap * 2;
  const fontOf = (cw: number) => Math.max(13, Math.round(cw * 0.095));
  const nameH = (cw: number) => Math.round(fontOf(cw) * 1.2 * 2 + cw * 0.08);
  const { cw } = slots ? fitGrid(slots, areaW, areaH, gap, nameH) : { cw: 0 };
  const coverH = Math.round(cw * (4 / 3));
  const font = fontOf(cw);
  const nh = nameH(cw);
  const badge = Math.max(14, Math.round(cw * 0.11));

  const covers = await Promise.all(shown.map((i) => loadCover(i.game.coverUrl, cw)));

  const header = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: L.center ? 'center' : 'flex-start', height: headerH, justifyContent: 'center' }}>
      <div style={{ display: 'flex', fontSize: Math.round(30 * s), color: C.accent, fontWeight: 700, letterSpacing: Math.round(8 * s) }}>
        {list?.ranked ? 'RANKING' : 'LISTA'}
      </div>
      <div
        style={{
          display: 'flex',
          fontSize: titleSize,
          fontWeight: 700,
          color: C.text,
          lineHeight: 1.08,
          letterSpacing: -1.5 * s,
          marginTop: Math.round(10 * s),
          textAlign: L.center ? 'center' : 'left',
          justifyContent: L.center ? 'center' : 'flex-start',
          lineClamp: format === 'story' ? 2 : 1,
          maxWidth: areaW,
        }}
      >
        {title}
      </div>
      {list && (
        <div style={{ display: 'flex', fontSize: Math.round(32 * s), color: C.text2, marginTop: Math.round(12 * s) }}>
          {`por @${list.user.username} · ${list.itemCount} ${list.itemCount === 1 ? 'jogo' : 'jogos'}`}
        </div>
      )}
    </div>
  );

  const card = (children: React.ReactNode, key: string | number) => (
    <div
      key={key}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: cw,
        height: coverH + nh,
        flexShrink: 0,
        borderRadius: Math.round(cw * 0.06),
        overflow: 'hidden',
        background: C.surface,
        border: `${Math.max(1, Math.round(cw * 0.012))}px solid #3a3f55`,
      }}
    >
      {children}
    </div>
  );

  const grid = (
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignContent: 'center', gap, flex: 1, width: '100%' }}>
      {shown.map((item, i) => {
        const tag = list?.ranked ? `#${item.position}` : item.game.releaseYear ? String(item.game.releaseYear) : null;
        return card(
          <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: coverH + nh }}>
            <div style={{ display: 'flex', position: 'relative', width: '100%', height: coverH, flexShrink: 0, background: C.bg2 }}>
              {covers[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={covers[i]!} width={cw} height={coverH} style={{ objectFit: 'cover' }} alt="" />
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '100%',
                    height: '100%',
                    padding: Math.round(cw * 0.1),
                    textAlign: 'center',
                    fontSize: Math.round(cw * 0.12),
                    fontWeight: 700,
                    color: C.muted,
                    backgroundImage: `linear-gradient(160deg, ${C.surface}, ${C.bg})`,
                  }}
                >
                  {item.game.title}
                </div>
              )}
              {tag && (
                <div
                  style={{
                    display: 'flex',
                    position: 'absolute',
                    top: Math.round(cw * 0.05),
                    left: Math.round(cw * 0.05),
                    padding: `${Math.round(badge * 0.2)}px ${Math.round(badge * 0.55)}px`,
                    borderRadius: 999,
                    background: 'rgba(13,14,18,0.82)',
                    border: `${Math.max(1, Math.round(badge * 0.1))}px solid ${list?.ranked ? C.accent : '#5cc8ff'}`,
                    color: C.text,
                    fontSize: badge,
                    fontFamily: 'BigShoulders',
                    fontWeight: 700,
                    letterSpacing: badge * 0.03,
                  }}
                >
                  {tag}
                </div>
              )}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                height: nh,
                flexShrink: 0,
                padding: `0 ${Math.round(cw * 0.06)}px`,
                borderTop: `${Math.max(1, Math.round(cw * 0.012))}px solid #5cc8ff`,
              }}
            >
              <div style={{ display: 'flex', fontSize: font, fontWeight: 700, color: C.text, lineHeight: 1.2, lineClamp: 2 }}>
                {item.game.title}
              </div>
            </div>
          </div>,
          item.game.id,
        );
      })}
      {overflow &&
        card(
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: coverH + nh,
              color: C.text,
              backgroundImage: `linear-gradient(160deg, ${C.surface}, ${C.bg})`,
            }}
          >
            <div style={{ display: 'flex', fontSize: Math.round(cw * 0.36), fontFamily: 'BigShoulders', fontWeight: 700, color: C.accent }}>{`+${rest}`}</div>
            <div style={{ display: 'flex', fontSize: font * 1.2, color: C.text2 }}>{rest === 1 ? 'jogo' : 'jogos'}</div>
          </div>,
          'rest',
        )}
      {slots === 0 && <div style={{ display: 'flex', fontSize: Math.round(36 * s), color: C.muted }}>Lista vazia</div>}
    </div>
  );

  const footer = (
    <div
      style={{
        display: 'flex',
        flexDirection: L.center ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: L.center ? 'center' : 'space-between',
        gap: Math.round(12 * s),
        height: footerH,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(16 * s) }}>
        <Logo size={Math.round(52 * s)} />
        <div style={{ display: 'flex', fontSize: Math.round(40 * s), fontWeight: 700, color: C.text, letterSpacing: -0.5 }}>savepoint</div>
      </div>
      <div style={{ display: 'flex', fontSize: Math.round(28 * s), color: C.muted }}>{new URL(SITE_URL).host}</div>
    </div>
  );

  const png = new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        fontFamily: 'Bricolage',
        background: C.bg,
        backgroundImage: 'linear-gradient(160deg, #1a1530 0%, #0d0e12 45%, #0b1a22 100%)',
      }}
    >
      <GradientLine />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          gap: sectionGap,
          padding: `${L.pad.top}px ${L.pad.side}px ${L.pad.bottom}px`,
        }}
      >
        {header}
        {grid}
        {footer}
      </div>
    </div>,
    { width: L.width, height: L.height, fonts: await fonts() },
  );

  const jpeg = await sharp(Buffer.from(await png.arrayBuffer()))
    .jpeg({ quality: format === 'og' ? 80 : 88, mozjpeg: true })
    .toBuffer();
  return jpeg;
}

/** Resposta HTTP com a imagem da lista. Dado de usuário: nunca guardado em cache. */
export function listImageResponse(jpeg: Buffer, fileName?: string) {
  const headers: Record<string, string> = { 'content-type': 'image/jpeg', 'cache-control': OG_CACHE.user };
  if (fileName) headers['content-disposition'] = `inline; filename="${fileName}"`;
  return new Response(new Uint8Array(jpeg), { headers });
}

/** Nome do arquivo baixado: savepoint-lista-<id>-<formato>.jpg */
export function listFileName(id: string, format: ListFormat) {
  return `savepoint-lista-${id}${format === 'story' ? '-stories' : ''}.jpg`;
}
