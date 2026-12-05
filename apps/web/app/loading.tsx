import { Skel, SkelPosters, SkelPostList, SkelSideBox } from '@/components/Skeleton';

/** Carregamento padrão (home e páginas sem esqueleto próprio): aparece na hora do clique. */
export default function Loading() {
  return (
    <div className="shell" role="status" aria-label="Carregando">
      <div className="page-head">
        <Skel w={280} h={36} />
      </div>
      <section className="section">
        <SkelPosters />
      </section>
      <div className="two-col">
        <section className="section">
          <SkelPostList count={3} />
        </section>
        <aside className="section">
          <SkelSideBox />
        </aside>
      </div>
    </div>
  );
}
