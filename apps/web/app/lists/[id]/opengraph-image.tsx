import { listImage, listImageResponse, loadList } from '@/lib/og-list';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/jpeg';
export const alt = 'Lista no Savepoint';

/** Prévia do link: a grade de capas da lista. Gerada a cada pedido (dado de usuário). */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return listImageResponse(await listImage(await loadList(id), 'og'));
}
