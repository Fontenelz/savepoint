import type { Profile } from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ProfileForm } from '@/components/forms';
import { api } from '@/lib/api';
import { getViewer } from '@/lib/session';

// Página pessoal: fora da busca.
export const metadata: Metadata = { title: 'Editar perfil', robots: { index: false, follow: false } };

export default async function SettingsPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/settings');
  const profile = await api<Profile>(`/users/${viewer.username}`);

  return (
    <div className="shell form-page">
      <div className="page-head">
        <h1 className="page-title">Editar perfil</h1>
        <p>
          Para escolher seu Top 4, abra a página de um jogo e toque em <strong>★ Top 4</strong>.
        </p>
      </div>
      <div className="section">
        <ProfileForm
          user={profile.user}
          syncedWith={viewer.steamLinked ? 'Steam' : viewer.googleLinked ? 'Google' : null}
        />
      </div>
      <div className="section">
        <Link href="/settings/steam" className="settings-link">
          <strong>Steam</strong>
          <span className="muted">Importe sua biblioteca e suas horas de jogo</span>
        </Link>
        <Link href="/settings/blocks" className="settings-link">
          <strong>Contas bloqueadas</strong>
          <span className="muted">Veja e desbloqueie quem você bloqueou</span>
        </Link>
      </div>
    </div>
  );
}
