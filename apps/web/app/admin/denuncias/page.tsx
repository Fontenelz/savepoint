import { REPORT_REASON_LABEL, type AdminReport, type ReportStatus } from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Avatar, Empty } from '@/components/bits';
import { ReportStatusButtons } from '@/components/ReportStatusButtons';
import { api } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { getViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Denúncias', robots: { index: false, follow: false } };

const TABS: { id: ReportStatus; label: string }[] = [
  { id: 'OPEN', label: 'Abertas' },
  { id: 'RESOLVED', label: 'Resolvidas' },
  { id: 'DISMISSED', label: 'Descartadas' },
];

const TARGET_LABEL: Record<AdminReport['targetType'], string> = {
  USER: 'Perfil',
  REVIEW: 'Review',
  CHECKPOINT: 'Checkpoint',
  REVIEW_COMMENT: 'Resposta em review',
  CHECKPOINT_COMMENT: 'Resposta em checkpoint',
};

/** Moderação: só para quem está em ADMIN_USERNAMES na API (os outros recebem 404). */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect('/login?next=/admin/denuncias');
  const { status: raw } = await searchParams;
  const status = TABS.find((t) => t.id === raw)?.id ?? 'OPEN';
  const reports = await api<AdminReport[]>(`/admin/reports?status=${status}`).catch(() => null);
  if (!reports) notFound();

  return (
    <div className="shell admin-reports">
      <div className="page-head">
        <h1 className="page-title">Denúncias</h1>
      </div>
      <nav className="feed-tabs connections-tabs" aria-label="Status das denúncias">
        {TABS.map((t) => (
          <Link key={t.id} href={t.id === 'OPEN' ? '/admin/denuncias' : `/admin/denuncias?status=${t.id}`} aria-current={t.id === status ? 'page' : undefined} replace>
            {t.label}
          </Link>
        ))}
      </nav>
      {reports.length === 0 ? (
        <Empty title={status === 'OPEN' ? 'Nenhuma denúncia aberta' : 'Nada por aqui'} />
      ) : (
        <ul className="report-list">
          {reports.map((r) => (
            <li key={r.id} className="report-item">
              <div className="report-item-head">
                <span className="report-tag">{TARGET_LABEL[r.targetType]}</span>
                <strong>{REPORT_REASON_LABEL[r.reason]}</strong>
                {r.sameTarget > 1 && <span className="report-count">{r.sameTarget} denúncias</span>}
                <span className="muted">{relativeTime(r.createdAt)}</span>
              </div>
              <div className="report-people">
                <Link href={`/u/${r.targetUser.username}`}>
                  <Avatar user={r.targetUser} size={22} /> @{r.targetUser.username}
                </Link>
                <span className="muted">denunciado por</span>
                <Link href={`/u/${r.reporter.username}`}>@{r.reporter.username}</Link>
              </div>
              {r.excerpt && <blockquote className="report-excerpt">{r.excerpt}</blockquote>}
              {r.details && (
                <p className="report-note">
                  <span className="muted">Detalhes:</span> {r.details}
                </p>
              )}
              <div className="report-item-actions">
                <Link href={r.path} className="btn btn-sm">
                  Ver conteúdo
                </Link>
                <ReportStatusButtons id={r.id} status={r.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
