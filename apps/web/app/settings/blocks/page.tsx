import type { UserSummary } from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar, Empty } from '@/components/bits';
import { UnblockButton } from '@/components/UnblockButton';
import { api } from '@/lib/api';
import { getViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Contas bloqueadas', robots: { index: false, follow: false } };

export default async function BlocksPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/settings/blocks');
  const blocked = await api<(UserSummary & { blockedAt: string })[]>('/me/blocks');

  return (
    <div className="shell form-page">
      <div className="page-head">
        <Link href="/settings" className="steam-back">
          ← Configurações
        </Link>
        <h1 className="page-title">Contas bloqueadas</h1>
        <p>Quem você bloqueou não pode seguir você, nem curtir ou responder o que você publica, e vocês não veem as respostas um do outro.</p>
      </div>
      <div className="section">
        {blocked.length === 0 ? (
          <Empty title="Você não bloqueou ninguém" />
        ) : (
          <ul className="blocked-list">
            {blocked.map((u) => (
              <li key={u.id} className="blocked-row">
                <Link href={`/u/${u.username}`}>
                  <Avatar user={u} size={40} />
                  <span>
                    <strong>{u.displayName}</strong>
                    <br />
                    <span className="muted">
                      @{u.username} · desde {new Date(u.blockedAt).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                    </span>
                  </span>
                </Link>
                <UnblockButton username={u.username} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
