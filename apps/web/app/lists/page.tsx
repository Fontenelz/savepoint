import type { Metadata } from 'next';
import { publicPageMeta } from '@/lib/site';
import Link from 'next/link';
import { Empty, ListCard, Pagination } from '@/components/bits';
import { cachedLists } from '@/lib/cached';

export const metadata: Metadata = publicPageMeta({
  title: 'Listas',
  description: 'Listas de jogos montadas pela comunidade do Savepoint: favoritos, rankings, recomendações e muito mais.',
  path: '/lists',
});

export default async function ListsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page = '1' } = await searchParams;
  // Igual para todos (vem do cache); "Criar lista" leva ao login quem não entrou (a própria /lists/new redireciona).
  const data = (await cachedLists(page)) ?? { items: [], total: 0, page: 1, pageSize: 24, totalPages: 1 };

  return (
    <div className="shell">
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h1 className="page-title">Listas</h1>
          <p>Coleções, rankings e recomendações feitas pela comunidade.</p>
        </div>
        <Link href="/lists/new" className="btn btn-primary">
          Criar lista
        </Link>
      </div>
      <div className="section">
        {data.items.length === 0 ? (
          <Empty title="Nenhuma lista ainda" />
        ) : (
          <div className="grid-lists">
            {data.items.map((l) => (
              <ListCard key={l.id} list={l} heading="h2" />
            ))}
          </div>
        )}
      </div>
      <Pagination page={data.page} totalPages={data.totalPages} hrefFor={(p) => `/lists?page=${p}`} />
    </div>
  );
}
