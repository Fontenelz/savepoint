'use client';

import type { FeedCheckpoint, FeedItem, UserSummary } from '@savepoint/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { checkpointPath, reviewPath, shortDate } from '@/lib/format';
import { checkpointLabel, checkpointRating, checkpointVerb } from '@/lib/journey';
import { Poster, Stars, UserLink } from './bits';
import { Icon, STATUS_COLOR, STATUS_ICON } from './Icon';
import { LikeButton } from './LikeButton';
import { Review } from './Review';
import { ReviewThread } from './ReviewThread';

/** Clique em área "vazia" do card abre a página do item; links e botões seguem normais. */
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

/**
 * Card do feed no mesmo formato das reviews da home: capa do jogo à esquerda, título, quem
 * escreveu/registrou, texto e rodapé (curtir, data, respostas). Review usa o próprio card da home.
 */
export function FeedCard({ item, viewer }: { item: FeedItem; viewer: UserSummary | null }) {
  const href = item.type === 'review' ? reviewPath(item.review) : checkpointPath(item.checkpoint);
  const open = useOpenOnClick(href);
  return (
    <div className="feed-card" onClick={open}>
      {item.type === 'review' ? (
        <Review log={item.review} canLike={Boolean(viewer)} viewer={viewer} />
      ) : (
        <CheckpointCard cp={item.checkpoint} viewer={viewer} />
      )}
    </div>
  );
}

/** Checkpoint no formato do card de review. */
function CheckpointCard({ cp, viewer }: { cp: FeedCheckpoint; viewer: UserSummary | null }) {
  const status = cp.save.status;
  const canInteract = Boolean(viewer);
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
          <Stars rating={checkpointRating(cp)} />
          <span className="tag" style={cp.kind === 'CLOSED' ? { color: STATUS_COLOR[status] } : undefined}>
            <Icon name={cp.kind === 'CLOSED' ? STATUS_ICON[status] : 'flag'} size={12} /> {checkpointLabel(cp)}
          </span>
          {cp.save.number > 1 && cp.kind !== 'STARTED' && (
            <span className="tag">
              <Icon name="save" size={12} /> Save {cp.save.number}
            </span>
          )}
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
          <p className="review-body muted">
            {cp.user.displayName} {checkpointVerb(cp)} {cp.game.title}.
          </p>
        )}
        <ReviewThread
          logId={cp.id}
          initialCount={cp.commentCount}
          canReply={canInteract}
          target="checkpoint"
          viewer={viewer}
          replyTo={cp.user.username}
        >
          <LikeButton logId={cp.id} initialLiked={cp.viewerLiked} initialCount={cp.likeCount} enabled={canInteract} target="checkpoint" />
          <span className="foot-meta">
            <Link href={checkpointPath(cp)} title="Link deste checkpoint">
              {shortDate(cp.playedOn)}
            </Link>
            {cp.platform && ` · ${cp.platform}`}
            {cp.hours != null && ` · ${Math.round(cp.hours)}h`}
          </span>
        </ReviewThread>
      </div>
    </article>
  );
}
