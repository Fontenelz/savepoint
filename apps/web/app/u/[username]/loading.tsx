import { Skel, SkelPostList } from '@/components/Skeleton';

/** Perfil carregando (e páginas de post sem esqueleto próprio): cabeçalho, abas e lista. */
export default function Loading() {
  return (
    <div className="shell" role="status" aria-label="Carregando">
      <header className="profile-head">
        <Skel w={84} h={84} r="50%" />
        <div className="profile-id skel-stack">
          <Skel w="45%" h={28} />
          <Skel w="65%" h={14} />
        </div>
        <Skel w={320} h={52} r="var(--radius-lg)" style={{ maxWidth: '100%' }} />
      </header>
      <Skel h={46} r="var(--radius-lg)" style={{ marginTop: 28 }} />
      <section className="section">
        <SkelPostList count={3} />
      </section>
    </div>
  );
}
