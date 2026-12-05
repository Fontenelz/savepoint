import { SkelPostList, SkelSideBox } from '@/components/Skeleton';

/** Feed carregando: título e abas já no lugar, posts e coluna direita em esqueleto. */
export default function Loading() {
  return (
    <div className="shell">
      <div className="page-head feed-head">
        <h1 className="page-title">Feed</h1>
      </div>
      <nav className="feed-tabs" aria-hidden>
        <a>Para você</a>
        <a>Seguindo</a>
      </nav>
      <div className="two-col">
        <section className="section feed-main">
          <SkelPostList count={5} />
        </section>
        <aside className="section feed-side">
          <SkelSideBox rows={2} />
          <SkelSideBox rows={5} />
        </aside>
      </div>
    </div>
  );
}
