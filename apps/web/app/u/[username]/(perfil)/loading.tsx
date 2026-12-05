import { SkelPostList } from '@/components/Skeleton';

/** Troca de aba do perfil: cabeçalho e abas ficam; só o conteúdo vira esqueleto. */
export default function Loading() {
  return (
    <section className="section">
      <SkelPostList count={3} />
    </section>
  );
}
