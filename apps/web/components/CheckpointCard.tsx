import type { FeedCheckpoint, UserSummary } from '@savepoint/shared';
import Link from 'next/link';
import { checkpointPath, shortDate } from '@/lib/format';
import { checkpointLabel, checkpointRating, checkpointVerb } from '@/lib/journey';
import { Poster, Stars, UserLink } from './bits';
import { ClickCard } from './ClickCard';
import { Icon, STATUS_COLOR, STATUS_ICON } from './Icon';
import { LikeButton } from './LikeButton';
import { ReviewThread } from './ReviewThread';

/** Card de checkpoint no mesmo formato do card de review (capa à esquerda), clicável como um todo. */
export function CheckpointCard({ cp, viewer }: { cp: FeedCheckpoint; viewer: UserSummary | null }) {
  const status = cp.save.status;
  const canInteract = Boolean(viewer);
  const canLike = canInteract && viewer!.id !== cp.user.id;
  return (
    <ClickCard href={checkpointPath(cp)}>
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
          <LikeButton logId={cp.id} initialLiked={cp.viewerLiked} initialCount={cp.likeCount} enabled={canLike} target="checkpoint" />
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
    </ClickCard>
  );
}
