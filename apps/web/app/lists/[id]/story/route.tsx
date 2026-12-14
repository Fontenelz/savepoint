import { listFileName, listImage, listImageResponse, loadList } from '@/lib/og-list';
import { OG_CACHE } from '@/lib/og';

/** GET /lists/:id/story — imagem vertical (1080×1920) da lista para os Stories. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const list = await loadList(id);
  if (!list) return new Response('Lista não encontrada', { status: 404, headers: { 'cache-control': OG_CACHE.user } });
  return listImageResponse(await listImage(list, 'story'), listFileName(id, 'story'));
}
