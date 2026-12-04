'use client';

import type { FeedCheckpoint, FeedItem } from '@savepoint/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { checkpointPath, relativeTime, reviewPath } from '@/lib/format';
import { checkpointLabel, checkpointRating, checkpointVerb } from '@/lib/journey';
import { Poster, Stars, UserLink } from './bits';
import { Icon, STATUS_COLOR, STATUS_ICON } from './Icon';
import { LikeButton } from './LikeButton';
import { Review } from './Review';
import { ReviewThread } from './ReviewThread';

/** Clique em área "vazia" do card abre a página do item (como no X); links e botões seguem normais. */
function useOpenOnClick(href: string) {
  const router = useRouter();
  return (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('a, button, textarea, input, summary, details, form, [role="menu"]')) return;
    // Texto selecionado: a pessoa estava copiando, não clicando.
    if (window.getSelection()?.toString()) return;
    if (e.metaKey || e.ctrlKey) window.open(href, '_blank');
    else router.push(href);
  };
}

export function FeedCard({ item, canInteract }: { item: FeedItem; canInteract: boolean }) {
  const href = item.type === 'review' ? reviewPath(item.review) : checkpointPath(item.checkpoint);
  const open = useOpenOnClick(href);
  const user = item.type === 'review' ? item.review.user : item.checkpoint.user;

  return (
    <div className="feed-card" onClick={open}>
      <p className="feed-card-kind muted">
        {item.type === 'review' ? (
          <>
            <Icon name="text" size={13} /> Review
          </>
        ) : (
          <>
            <Icon name="flag" size={13} /> Checkpoint
          </>
        )}
        <span aria-hidden> · </span>
        <Link href={href} title="Abrir">
          <time dateTime={item.at} suppressHydrationWarning>
            {relativeTime(item.at)}
          </time>
        </Link>
        <span className="sr-only">de {user.displayName}</span>
      </p>
      {item.type === 'review' ? (
        <Review log={item.review} canLike={canInteract} />
      ) : (
        <CheckpointCard cp={item.checkpoint} canInteract={canInteract} />
      )}
    </div>
  );
}

/** Card de checkpoint no feed: mesmo formato do card de review. */
function CheckpointCard({ cp, canInteract }: { cp: FeedCheckpoint; canInteract: boolean }) {
  const status = cp.save.status;
  return (
    <article className="review">
      <Poster game={cp.game} tip={false} />
      <div>
        <Link href={`/games/${cp.game.slug}`} className="review-game">
          {cp.game.title}
          {cp.game.releaseYear && <small>{cp.game.releaseYear}</small>}
        </Link>
        <div className="review-head">
          <UserLink user={cp.user} />
          <span className="tag" style={cp.kind === 'CLOSED' ? { color: STATUS_COLOR[status] } : undefined}>
            {cp.kind === 'CLOSED' && <Icon name={STATUS_ICON[status]} size={12} />} {checkpointLabel(cp)}
          </span>
          {cp.save.number > 1 && cp.kind !== 'STARTED' && (
            <span className="tag">
              <Icon name="save" size={12} /> Save {cp.save.number}
            </span>
          )}
          <Stars rating={checkpointRating(cp)} />
        </div>
        {cp.note ? (
          cp.spoiler ? (
            <details className="spoiler">
              <summary>Esta anotação contém spoilers — mostrar mesmo assim</summary>
              <p className="review-body">{cp.note}</p>
            </details>
          ) : (
            <p className="review-body">{cp.note}</p>
          )
        ) : (
          <p className="feed-card-verb muted">
            {cp.user.displayName} {checkpointVerb(cp)} {cp.game.title}
          </p>
        )}
        <ReviewThread logId={cp.id} initialCount={cp.commentCount} canReply={canInteract} target="checkpoint">
          <LikeButton
            logId={cp.id}
            initialLiked={cp.viewerLiked}
            initialCount={cp.likeCount}
            enabled={canInteract}
            target="checkpoint"
          />
          <span className="foot-meta">
            {cp.platform && cp.platform}
            {cp.platform && cp.hours != null && ' · '}
            {cp.hours != null && `${Math.round(cp.hours)}h`}
          </span>
        </ReviewThread>
      </div>
    </article>
  );
}
