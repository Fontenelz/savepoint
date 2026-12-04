'use client';

import { PLAY_STATUS_LABEL, type FeedItem, type GameSummary, type UserSummary } from '@savepoint/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { checkpointPath, relativeTime, reviewPath } from '@/lib/format';
import { checkpointLabel, checkpointRating, checkpointVerb } from '@/lib/journey';
import { Avatar, Stars } from './bits';
import { GameCover } from './GameCover';
import { Icon, STATUS_COLOR, STATUS_ICON } from './Icon';
import { LikeButton } from './LikeButton';
import { ReviewThread } from './ReviewThread';
import { ShareButton } from './ShareButton';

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

/**
 * Card do feed no formato de post do X: foto de quem postou à esquerda, conteúdo no meio
 * (nome, @usuário, tempo, texto e ações) e o jogo (capa + título) à direita.
 */
export function FeedCard({ item, viewer }: { item: FeedItem; viewer: UserSummary | null }) {
  const canInteract = Boolean(viewer);
  if (item.type === 'review') {
    const r = item.review;
    const href = reviewPath(r);
    return (
      <Shell href={href} at={item.at} user={r.user} game={r.game}>
        <p className="fc-kind">
          <span className="tag">
            <Icon name="text" size={12} /> Review
          </span>
          <span className="tag" style={{ color: STATUS_COLOR[r.save.status] }}>
            <Icon name={STATUS_ICON[r.save.status]} size={12} /> {PLAY_STATUS_LABEL[r.save.status]}
          </span>
          {r.save.number > 1 && (
            <span className="tag">
              <Icon name="save" size={12} /> Save {r.save.number}
            </span>
          )}
          <Stars rating={r.rating} />
          {r.liked && <Icon name="heart" size={13} fill className="heart" />}
        </p>
        {r.review && <Text spoiler={r.spoiler} label="Esta review contém spoilers">{r.review}</Text>}
        <ReviewThread logId={r.id} initialCount={r.commentCount} canReply={canInteract} viewer={viewer} replyTo={r.user.username}>
          <LikeButton logId={r.id} initialLiked={r.viewerLiked} initialCount={r.likeCount} enabled={canInteract} />
          <ShareButton path={href} title={`Review de ${r.game.title} por ${r.user.displayName}`} compact />
        </ReviewThread>
      </Shell>
    );
  }

  const cp = item.checkpoint;
  const status = cp.save.status;
  return (
    <Shell href={checkpointPath(cp)} at={item.at} user={cp.user} game={cp.game}>
      <p className="fc-kind">
        <span className="tag" style={cp.kind === 'CLOSED' ? { color: STATUS_COLOR[status] } : undefined}>
          <Icon name={cp.kind === 'CLOSED' ? STATUS_ICON[status] : 'flag'} size={12} /> {checkpointLabel(cp)}
        </span>
        {cp.save.number > 1 && cp.kind !== 'STARTED' && (
          <span className="tag">
            <Icon name="save" size={12} /> Save {cp.save.number}
          </span>
        )}
        <Stars rating={checkpointRating(cp)} />
        {(cp.platform || cp.hours != null) && (
          <span className="fc-extra muted">
            {[cp.platform, cp.hours != null ? `${Math.round(cp.hours)}h` : null].filter(Boolean).join(' · ')}
          </span>
        )}
      </p>
      {cp.note ? (
        <Text spoiler={cp.spoiler} label="Esta anotação contém spoilers">
          {cp.note}
        </Text>
      ) : (
        <p className="fc-text fc-verb">
          {checkpointVerb(cp)[0].toUpperCase() + checkpointVerb(cp).slice(1)} {cp.game.title}.
        </p>
      )}
      <ReviewThread logId={cp.id} initialCount={cp.commentCount} canReply={canInteract} target="checkpoint" viewer={viewer} replyTo={cp.user.username}>
        <LikeButton logId={cp.id} initialLiked={cp.viewerLiked} initialCount={cp.likeCount} enabled={canInteract} target="checkpoint" />
      </ReviewThread>
    </Shell>
  );
}

function Shell({
  href,
  at,
  user,
  game,
  children,
}: {
  href: string;
  at: string;
  user: UserSummary;
  game: GameSummary;
  children: ReactNode;
}) {
  const open = useOpenOnClick(href);
  const profile = `/u/${user.username}`;
  return (
    <article className="feed-card" onClick={open}>
      <Link href={profile} className="fc-avatar" aria-label={user.displayName}>
        <Avatar user={user} size={40} />
      </Link>
      <div className="fc-body">
        <p className="fc-head">
          <Link href={profile} className="fc-name">
            {user.displayName}
          </Link>
          <span className="fc-handle muted">@{user.username}</span>
          <span className="muted" aria-hidden>
            ·
          </span>
          <Link href={href} className="fc-time muted" title="Abrir">
            <time dateTime={at} suppressHydrationWarning>
              {relativeTime(at)}
            </time>
          </Link>
        </p>
        {children}
      </div>
      <Link href={`/games/${game.slug}`} className="fc-game" title={game.title}>
        <GameCover game={game} />
        <span>{game.title}</span>
      </Link>
    </article>
  );
}

/** Texto do post: com spoiler fica escondido até a pessoa abrir. */
function Text({ spoiler, label, children }: { spoiler: boolean; label: string; children: string }) {
  if (!spoiler) return <p className="fc-text">{children}</p>;
  return (
    <details className="spoiler">
      <summary>{label} — mostrar mesmo assim</summary>
      <p className="fc-text">{children}</p>
    </details>
  );
}
