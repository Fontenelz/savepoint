'use client';

import { useState, useTransition } from 'react';
import { toggleCheckpointLikeAction, toggleReviewLikeAction } from '@/app/actions';
import { Icon } from './Icon';
import { useHeartPop } from './useHeartPop';

export function LikeButton({
  logId,
  initialLiked,
  initialCount,
  enabled,
  target = 'review',
}: {
  logId: string;
  initialLiked: boolean;
  initialCount: number;
  enabled: boolean;
  /** O que está sendo curtido: review (id do save) ou checkpoint. */
  target?: 'review' | 'checkpoint';
}) {
  const [state, setState] = useState({ liked: initialLiked, count: initialCount });
  const [pending, start] = useTransition();
  const pop = useHeartPop();

  const label = `${state.count} ${state.count === 1 ? 'curtida' : 'curtidas'}`;
  const count = <span className="like-count">{state.count}</span>;
  if (!enabled) {
    return (
      <span className="like-btn" role="img" title={label} aria-label={label}>
        <Icon name="heart" size={17} /> {count}
      </span>
    );
  }

  return (
    <button
      type="button"
      className={`like-btn ${state.liked ? 'on' : ''}`}
      disabled={pending}
      aria-pressed={state.liked}
      aria-label={`${state.liked ? 'Descurtir' : 'Curtir'} ${target} (${label})`}
      title={label}
      onAnimationEnd={pop.onAnimationEnd}
      onClick={() => {
        const prev = state;
        pop.trigger(prev.liked);
        // Atualização otimista: a UI responde na hora, o servidor confirma depois.
        setState({ liked: !prev.liked, count: prev.count + (prev.liked ? -1 : 1) });
        start(async () => {
          const res = await (target === 'checkpoint' ? toggleCheckpointLikeAction : toggleReviewLikeAction)(logId);
          if (res.ok) setState({ liked: res.data.liked, count: res.data.likeCount });
          else setState(prev);
        });
      }}
    >
      <Icon name="heart" size={17} fill={state.liked} className={pop.className} /> {count}
    </button>
  );
}
