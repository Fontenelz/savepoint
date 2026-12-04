import { PLAY_STATUS_LABEL, type CheckpointDetail } from '@savepoint/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Poster, SectionHead, Stars, UserLink } from '@/components/bits';
import { Icon, STATUS_COLOR, STATUS_ICON } from '@/components/Icon';
import { LikeButton } from '@/components/LikeButton';
import { ReviewThread } from '@/components/ReviewThread';
import { ShareButton } from '@/components/ShareButton';
import { apiOrNotFound } from '@/lib/api';
import { checkpointPath, relativeTime, reviewPath, shortDate } from '@/lib/format';
import { checkpointLabel, checkpointRating, checkpointVerb } from '@/lib/journey';
import { getViewer } from '@/lib/session';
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

export default async function CheckpointPage({ params }: Props) {
  const { username, id } = await params;
  const [cp, viewer] = await Promise.all([getCheckpoint(id), getViewer()]);
  // O checkpoint precisa ser de quem está na URL (o layout do perfil já carrega essa pessoa).
  if (cp.user.username !== username) notFound();
  const canInteract = Boolean(viewer);
  const status = cp.save.status;

  return (
    <section className="section" style={{ maxWidth: 780 }}>
      <article className="review checkpoint-page">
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
            {!cp.isPublic && (
              <span className="tag" title="Privado: só você vê">
                <Icon name="lock" size={12} /> Privado
              </span>
            )}
          </div>

          <p className="checkpoint-meta muted">
            {shortDate(cp.playedOn)}
            {cp.platform && ` · ${cp.platform}`}
            {cp.hours != null && ` · ${Math.round(cp.hours)}h jogadas`}
            {` · registrado ${relativeTime(cp.createdAt)}`}
          </p>

          {cp.note &&
            (cp.spoiler ? (
              <details className="spoiler">
                <summary>Esta anotação contém spoilers — mostrar mesmo assim</summary>
                <p className="review-body">{cp.note}</p>
              </details>
            ) : (
              <p className="review-body">{cp.note}</p>
            ))}

          <ReviewThread logId={cp.id} initialCount={cp.commentCount} canReply={canInteract} target="checkpoint" defaultOpen>
            <LikeButton
              logId={cp.id}
              initialLiked={cp.viewerLiked}
              initialCount={cp.likeCount}
              enabled={canInteract}
              target="checkpoint"
            />
            {cp.isPublic && (
              <ShareButton path={checkpointPath(cp)} title={`${cp.user.displayName} ${checkpointVerb(cp)} ${cp.game.title}`} compact />
            )}
          </ReviewThread>
        </div>
      </article>

      {cp.save.hasReview && (
        <p className="checkpoint-review-link">
          <Link href={reviewPath({ id: cp.save.id, user: cp.user })}>
            <Icon name="text" size={14} /> Ler a review {cp.save.number > 1 ? `do Save ${cp.save.number}` : 'deste jogo'}
          </Link>
        </p>
      )}

      {cp.timeline.length > 1 && (
        <section className="section">
          <SectionHead title={`Linha do tempo · Save ${cp.save.number} · ${PLAY_STATUS_LABEL[status]}`} />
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

      <p className="muted" style={{ fontSize: 13 }}>
        <Link href={`/u/${cp.user.username}/diary`}>Diário de {cp.user.displayName}</Link>
        {' · '}
        <Link href={`/games/${cp.game.slug}`}>Página de {cp.game.title}</Link>
      </p>
    </section>
  );
}
