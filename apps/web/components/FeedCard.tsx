import type { FeedItem, UserSummary } from '@savepoint/shared';
import { CheckpointCard } from './CheckpointCard';
import { Review } from './Review';

/** Item do feed: os mesmos cards de review e checkpoint usados no resto do site. */
export function FeedCard({ item, viewer }: { item: FeedItem; viewer: UserSummary | null }) {
  return item.type === 'review' ? (
    <Review log={item.review} viewer={viewer} />
  ) : (
    <CheckpointCard cp={item.checkpoint} viewer={viewer} />
  );
}
