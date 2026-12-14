import { listFileName, listImage, listImageResponse, loadList } from '@/lib/og-list';
import { OG_CACHE } from '@/lib/og';

/** GET /lists/:id/image — imagem horizontal (1920×1080) da lista, para baixar ou postar. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const list = await loadList(id);
  if (!list) return new Response('Lista não encontrada', { status: 404, headers: { 'cache-control': OG_CACHE.user } });
  return listImageResponse(await listImage(list, 'wide'), listFileName(id, 'wide'));
}
