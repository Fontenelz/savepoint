import { PLAY_STATUS_LABEL, type CheckpointDetail } from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BackBar } from '@/components/BackBar';
import { Avatar, SectionHead, Stars } from '@/components/bits';
import { GameLink, LinkCover } from '@/components/CoverMorph';
import { Icon, STATUS_COLOR, STATUS_ICON } from '@/components/Icon';
import { LikeButton } from '@/components/LikeButton';
import { ReviewThread } from '@/components/ReviewThread';
import { ReportButton } from '@/components/ReportDialog';
import { ShareButton } from '@/components/ShareButton';
import { apiOrNotFound } from '@/lib/api';
import { checkpointPath, relativeTime, reviewPath, shortDate } from '@/lib/format';
import { checkpointLabel, checkpointRating, checkpointVerb } from '@/lib/journey';
import { getViewer } from '@/lib/session';
import { toUserSummary } from '@/lib/user';
import { metaDescription, publicPageMeta } from '@/lib/site';

type Props = { params: Promise<{ username: string; id: string }> };

/** Mesmo checkpoint para os metadados e para a página, numa só ida à API. */
const getCheckpoint = cache((id: string) => apiOrNotFound<CheckpointDetail>(`/logs/${encodeURIComponent(id)}`));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const cp = await getCheckpoint(id);
  const game = cp.game.releaseYear ? `${cp.game.title} (${cp.game.releaseYear})` : cp.game.title;
  const title = `${cp.user.displayName} ${checkpointVerb(cp)} ${game}`;
  // Privado: só o dono chega aqui, e a página fica fora da busca.
  if (!cp.isPublic) return { title, robots: { index: false, follow: false } };
  // Spoiler: a anotação não vai para a prévia do link.
  const note = cp.note && !cp.spoiler ? ` — ${cp.note}` : '';
  return publicPageMeta({
    title,
    description: metaDescription(`${checkpointLabel(cp)} em ${shortDate(cp.playedOn)}${note}`),
    path: checkpointPath(cp),
    type: 'article',
  });
}

/**
 * Página do checkpoint no formato de um post do X: barra com ← voltar, autor, conteúdo, data,
 * contadores, ações e as respostas logo abaixo. Sem o cabeçalho do perfil.
 */
export default async function CheckpointPage({ params }: Props) {
  const { username, id } = await params;
  const [cp, viewer] = await Promise.all([getCheckpoint(id), getViewer()]);
  // O checkpoint precisa ser de quem está na URL.
  if (cp.user.username !== username) notFound();
  const canInteract = Boolean(viewer);
  const status = cp.save.status;
  const profile = `/u/${cp.user.username}`;

  return (
    <div className="shell post-shell">
      <BackBar title="Checkpoint" fallback={profile} />

      <article className="post">
        <header className="post-author">
          <Link href={profile}>
            <Avatar user={cp.user} size={44} />
          </Link>
          <Link href={profile} className="post-author-name">
            <strong>{cp.user.displayName}</strong>
            <span className="muted">@{cp.user.username}</span>
          </Link>
          {/* Status, save e nota no canto, alinhados à direita (como o "⋯" do X) */}
          <div className="post-action">
            <span className="tag" style={cp.kind === 'CLOSED' ? { color: STATUS_COLOR[status] } : undefined}>
              {cp.kind === 'CLOSED' && <Icon name={STATUS_ICON[status]} size={12} />} {checkpointLabel(cp)}
            </span>
            {cp.save.number > 1 && cp.kind !== 'STARTED' && (
              <span className="tag">
                <Icon name="save" size={12} /> Save {cp.save.number}
              </span>
            )}
            <Stars rating={checkpointRating(cp)} />
            {!cp.isPublic && (
              <span className="tag" title="Privado: só você vê">
                <Icon name="lock" size={12} /> Privado
              </span>
            )}
          </div>
        </header>


        {cp.note ? (
          cp.spoiler ? (
            <details className="spoiler">
              <summary>Esta anotação contém spoilers — mostrar mesmo assim</summary>
              <p className="post-text">{cp.note}</p>
            </details>
          ) : (
            <p className="post-text">{cp.note}</p>
          )
        ) : (
          <p className="post-text">
            {checkpointVerb(cp)[0].toUpperCase() + checkpointVerb(cp).slice(1)} {cp.game.title}.
          </p>
        )}

        {/* O jogo como "cartão anexado", como uma prévia de link no X */}
        <GameLink game={cp.game} className="post-game">
          <LinkCover game={cp.game} />
          <span>
            <strong>{cp.game.title}</strong>
            <span className="muted">
              {[cp.game.releaseYear, cp.game.developer].filter(Boolean).join(' · ')}
            </span>
            <span className="muted">
              Save {cp.save.number} · {PLAY_STATUS_LABEL[status]}
            </span>
          </span>
        </GameLink>

        <p className="post-meta muted">
          <time dateTime={cp.playedOn}>{shortDate(cp.playedOn)}</time>
          {cp.platform && ` · ${cp.platform}`}
          {cp.hours != null && ` · ${Math.round(cp.hours)}h jogadas`}
          {' · registrado '}
          <time dateTime={cp.createdAt}>{relativeTime(cp.createdAt)}</time>
        </p>

        {cp.save.hasReview && (
          <Link href={reviewPath({ id: cp.save.id, user: cp.user })} className="post-review-link">
            <Icon name="text" size={14} /> Ler a review {cp.save.number > 1 ? `do Save ${cp.save.number}` : 'deste jogo'}
          </Link>
        )}

        <div className="post-actions">
          <ReviewThread logId={cp.id} initialCount={cp.commentCount} canReply={canInteract} target="checkpoint" defaultOpen viewer={toUserSummary(viewer)} replyTo={cp.user.username}>
            <LikeButton
              logId={cp.id}
              initialLiked={cp.viewerLiked}
              initialCount={cp.likeCount}
              enabled={canInteract && viewer!.id !== cp.user.id}
              target="checkpoint"
            />
            {cp.isPublic && (
              <ShareButton path={checkpointPath(cp)} compact />
            )}
            {viewer && viewer.id !== cp.user.id && (
              <ReportButton targetType="CHECKPOINT" targetId={cp.id} owner={cp.user.username} />
            )}
          </ReviewThread>
        </div>
      </article>

      {cp.timeline.length > 1 && (
        <section className="section post-timeline">
          <SectionHead title={`Linha do tempo · Save ${cp.save.number}`} />
          <ol className="cp-timeline">
            {cp.timeline.map((t) => {
              const current = t.id === cp.id;
              return (
                <li key={t.id} className={current ? 'current' : ''}>
                  <Link href={checkpointPath(t)} aria-current={current ? 'page' : undefined}>
                    <span className="cp-timeline-date mono">{shortDate(t.playedOn)}</span>
                    <span className="cp-timeline-body">
                      <b>{checkpointLabel(t)}</b>
                      {t.hours != null && <span className="muted"> · {Math.round(t.hours)}h</span>}
                      {t.note && (
                        <span className="cp-timeline-note muted">{t.spoiler ? 'Anotação com spoiler' : t.note}</span>
                      )}
                    </span>
                    {!t.isPublic && <Icon name="lock" size={13} />}
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
