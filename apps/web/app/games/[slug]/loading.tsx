import { PendingCover } from '@/components/CoverMorph';
import { Skel, SkelPostList } from '@/components/Skeleton';

/** Página do jogo carregando: fundo, capa, título, painel e reviews em esqueleto. */
export default function Loading() {
  return (
    <>
      {/* has-art: a maioria dos jogos tem banner, e assim a capa já fica na posição final. */}
      <div className="backdrop has-art" aria-hidden />
      <div className="shell game-layout" role="status" aria-label="Carregando">
        <div className="game-cover">
          <div className="game-cover-art">
            <PendingCover />
          </div>
        </div>
        <div className="game-main">
          <div className="skel-stack">
            <Skel w="70%" h={40} />
            <Skel w="40%" h={16} />
            <Skel h={56} r="var(--radius-lg)" style={{ marginTop: 12 }} />
            <Skel w="95%" />
            <Skel w="85%" />
          </div>
          <section className="section">
            <SkelPostList count={2} cover={false} />
          </section>
        </div>
        <div className="game-side hide-sm">
          <Skel h={340} r="var(--radius-lg)" />
        </div>
      </div>
    </>
  );
}
