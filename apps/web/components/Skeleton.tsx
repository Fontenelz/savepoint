import type { CSSProperties } from 'react';

/**
 * Peças dos esqueletos de carregamento (`loading.tsx`): aparecem na hora do clique, no lugar
 * da página, enquanto o servidor busca os dados.
 */
export function Skel({
  w = '100%',
  h = 14,
  r,
  style,
  className,
}: {
  w?: number | string;
  h?: number | string;
  r?: number | string;
  style?: CSSProperties;
  className?: string;
}) {
  return <span className={className ? `skel ${className}` : 'skel'} style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden />;
}

/** Card de review/checkpoint: capa à esquerda, título, autor, texto e rodapé. */
export function SkelPost({ cover = true }: { cover?: boolean }) {
  return (
    <div className="post-card">
      <div className={`review ${cover ? '' : 'no-cover'}`}>
        {cover && <Skel h="auto" style={{ aspectRatio: '3 / 4' }} />}
        <div className="skel-stack">
          {cover && <Skel w="45%" h={20} />}
          <Skel w="60%" h={14} />
          <Skel w="95%" />
          <Skel w="70%" />
          <Skel w="35%" h={12} style={{ marginTop: 6 }} />
        </div>
      </div>
    </div>
  );
}

export function SkelPostList({ count = 4, cover = true }: { count?: number; cover?: boolean }) {
  return (
    <div className="skel-list" role="status" aria-label="Carregando">
      {Array.from({ length: count }, (_, i) => (
        <SkelPost key={i} cover={cover} />
      ))}
    </div>
  );
}

/** Caixa da coluna direita (Quem seguir, Top 5...). */
export function SkelSideBox({ rows = 4 }: { rows?: number }) {
  return (
    <div className="side-box">
      <Skel w="55%" h={20} />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skel-stack" style={{ gap: 6 }}>
          <Skel w="40%" h={11} />
          <Skel w="75%" h={15} />
        </div>
      ))}
    </div>
  );
}

/** Fileira de capas (carrosséis, grades). */
export function SkelPosters({ count = 6 }: { count?: number }) {
  return (
    <div className="skel-posters" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <Skel key={i} h="auto" style={{ aspectRatio: '3 / 4' }} />
      ))}
    </div>
  );
}

/** Página de um post (checkpoint/review): barra ← título, autor, texto, jogo e ações. */
export function SkelPostPage({ title }: { title: string }) {
  return (
    <div className="shell post-shell" role="status" aria-label="Carregando">
      <div className="back-bar">
        <Skel w={36} h={36} r="50%" />
        <h1>{title}</h1>
      </div>
      <article className="post">
        <div className="post-author">
          <Skel w={44} h={44} r="50%" />
          <div className="skel-stack" style={{ flex: 1, gap: 6 }}>
            <Skel w="40%" h={15} />
            <Skel w="25%" h={12} />
          </div>
        </div>
        <Skel w="90%" h={18} />
        <Skel w="75%" h={18} />
        <Skel h={88} r="var(--radius-lg)" />
        <Skel w="50%" h={13} />
      </article>
    </div>
  );
}
