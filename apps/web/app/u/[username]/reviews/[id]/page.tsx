import { PLAY_STATUS_LABEL, ratingToStars, type ReviewView } from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { BackBar } from '@/components/BackBar';
import { Avatar, Stars } from '@/components/bits';
import { GameLink, LinkCover } from '@/components/CoverMorph';
import { Icon, STATUS_COLOR, STATUS_ICON } from '@/components/Icon';
import { LikeButton } from '@/components/LikeButton';
import { ReviewThread } from '@/components/ReviewThread';
import { ReportButton } from '@/components/ReportDialog';
import { ShareButton } from '@/components/ShareButton';
import { apiOrNotFound } from '@/lib/api';
import { reviewPath, shortDate } from '@/lib/format';
import { getViewer } from '@/lib/session';
import { toUserSummary } from '@/lib/user';
import { metaDescription, publicPageMeta } from '@/lib/site';

type Props = { params: Promise<{ username: string; id: string }> };

/** Mesma review para os metadados e para a página, numa só ida à API. */
const getReview = cache((id: string) => apiOrNotFound<ReviewView>(`/saves/${encodeURIComponent(id)}`));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const r = await getReview(id);
  const game = r.game.releaseYear ? `${r.game.title} (${r.game.releaseYear})` : r.game.title;
  const save = r.save.number > 1 ? ` · Save ${r.save.number}` : '';
  const stars = ratingToStars(r.rating);
  // Spoiler: o texto não vai para a prévia (WhatsApp, X, Discord mostram a descrição).
  const body = r.spoiler ? 'Review com spoilers — abra para ler.' : (r.review ?? '');
  const path = reviewPath(r);
  return publicPageMeta({
    title: `Review de ${game} por ${r.user.displayName}${save}`,
    // Prévia no estilo Letterboxd: "Review ★★★★ de Jogo (ano)", e o texto da review embaixo.
    shareTitle: `Review ${stars ? `${stars} ` : ''}de ${game}`,
    description: metaDescription(`${r.user.displayName} · ${PLAY_STATUS_LABEL[r.save.status]}${save}${body ? ` — ${body}` : ''}`),
    path,
    type: 'article',
    image: { url: `${path}/og`, alt: `Review de ${r.game.title}` },
  });
}

/**
 * Página da review no formato de um post do X (mesmo formato da página do checkpoint):
 * barra com ← voltar, autor, review, jogo como cartão anexado, data, ações e respostas.
 */
export default async function ReviewPage({ params }: Props) {
  const { username, id } = await params;
  const [review, viewer] = await Promise.all([getReview(id), getViewer()]);
  // A review precisa ser de quem está na URL.
  if (review.user.username !== username) notFound();
  const status = review.save.status;
  const profile = `/u/${review.user.username}`;
  const path = reviewPath(review);

  return (
    <div className="shell post-shell">
      <BackBar title="Review" fallback={`${profile}/reviews`} />

      <article className="post">
        <header className="post-author">
          <Link href={profile}>
            <Avatar user={review.user} size={44} />
          </Link>
          <Link href={profile} className="post-author-name">
            <strong>{review.user.displayName}</strong>
            <span className="muted">@{review.user.username}</span>
          </Link>
          {/* Status, save e nota no canto, alinhados à direita (como o "⋯" do X) */}
          <div className="post-action">
            <span className="tag" style={{ color: STATUS_COLOR[status] }}>
              <Icon name={STATUS_ICON[status]} size={12} /> {PLAY_STATUS_LABEL[status]}
            </span>
            {review.save.number > 1 && (
              <span className="tag" title="Rejogou: esta é a avaliação de uma nova jornada">
                <Icon name="save" size={12} /> Save {review.save.number}
              </span>
            )}
            <Stars rating={review.rating} />
            {review.liked && <Icon name="heart" size={14} fill className="heart" />}
          </div>
        </header>


        {review.review &&
          (review.spoiler ? (
            <details className="spoiler">
              <summary>Esta review contém spoilers — mostrar mesmo assim</summary>
              <p className="post-text">{review.review}</p>
            </details>
          ) : (
            <p className="post-text">{review.review}</p>
          ))}

        {/* O jogo como "cartão anexado", como uma prévia de link no X */}
        <GameLink game={review.game} className="post-game">
          <LinkCover game={review.game} />
          <span>
            <strong>{review.game.title}</strong>
            <span className="muted">{[review.game.releaseYear, review.game.developer].filter(Boolean).join(' · ')}</span>
            <span className="muted">
              Save {review.save.number} · {PLAY_STATUS_LABEL[status]}
            </span>
          </span>
        </GameLink>

        <p className="post-meta muted">
          <time dateTime={review.save.endedAt ?? review.createdAt}>{shortDate(review.save.endedAt ?? review.createdAt)}</time>
          {review.platform && ` · ${review.platform}`}
          {review.hours != null && ` · ${Math.round(review.hours)}h jogadas`}
        </p>

        <div className="post-actions">
          <ReviewThread logId={review.id} initialCount={review.commentCount} canReply={Boolean(viewer)} defaultOpen viewer={toUserSummary(viewer)} replyTo={review.user.username}>
            <LikeButton
              logId={review.id}
              initialLiked={review.viewerLiked}
              initialCount={review.likeCount}
              enabled={Boolean(viewer) && viewer!.id !== review.user.id}
            />
            <ShareButton path={path} compact story={{ path: `${path}/story`, fileName: `savepoint-${review.game.slug}.png` }} />
            {viewer && viewer.id !== review.user.id && (
              <ReportButton targetType="REVIEW" targetId={review.id} owner={review.user.username} />
            )}
          </ReviewThread>
        </div>
      </article>

      <p className="post-more muted">
        <Link href={`${profile}/reviews`}>Todas as reviews de {review.user.displayName}</Link>
      </p>
    </div>
  );
}
