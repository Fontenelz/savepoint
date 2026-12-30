import type { FollowEntry, Paginated } from '@savepoint/shared';
import Link from 'next/link';
import { Avatar, Empty, Pagination, avatarUser } from '@/components/bits';
import { MorphItem, ProfileLink } from '@/components/CoverMorph';
import { FollowButton } from '@/components/FollowButton';
import { api } from '@/lib/api';
import { getProfile } from '@/lib/profile';
import { getViewer } from '@/lib/session';

type Kind = 'followers' | 'following';

/** Páginas /u/:u/followers e /u/:u/following: abas, lista de pessoas e botão de seguir. */
export async function Connections({ username, kind, page }: { username: string; kind: Kind; page: string }) {
  const [profile, viewer, data] = await Promise.all([
    getProfile(username),
    getViewer(),
    api<Paginated<FollowEntry>>(`/users/${encodeURIComponent(username)}/${kind}?page=${encodeURIComponent(page)}`),
  ]);
  const base = `/u/${profile.user.username}`;
  const { counts } = profile;
  const tabs: { id: Kind; label: string }[] = [
    { id: 'followers', label: `${counts.followers} ${counts.followers === 1 ? 'seguidor' : 'seguidores'}` },
    { id: 'following', label: `${counts.following} seguindo` },
  ];

  return (
    <section className="section connections">
      <nav className="feed-tabs connections-tabs" aria-label="Seguidores e seguindo">
        {tabs.map((t) => (
          <Link key={t.id} href={`${base}/${t.id}`} aria-current={t.id === kind ? 'page' : undefined} replace scroll={false}>
            {t.label}
          </Link>
        ))}
      </nav>
      {data.items.length === 0 ? (
        <Empty
          title={
            kind === 'followers'
              ? profile.isMe
                ? 'Ninguém segue você ainda'
                : 'Ninguém segue esta pessoa ainda'
              : profile.isMe
                ? 'Você ainda não segue ninguém'
                : 'Esta pessoa ainda não segue ninguém'
          }
        >
          {profile.isMe && kind === 'following' && (
            <p>
              Veja sugestões no <Link href="/feed">feed</Link>.
            </p>
          )}
        </Empty>
      ) : (
        <ul className="connections-list">
          {data.items.map((u) => (
            <li key={u.id} className="connection">
              <ProfileLink user={avatarUser(u)} className="connection-who">
                <MorphItem slug={u.username}>
                  <Avatar user={u} size={44} />
                </MorphItem>
                <span className="connection-text">
                  <strong className="connection-name">{u.displayName}</strong>
                  <span className="connection-handle">
                    @{u.username}
                    {/* Na própria lista de seguidores todos seguem você: a etiqueta não diria nada. */}
                    {u.followsViewer && !(profile.isMe && kind === 'followers') && (
                      <span className="connection-badge">Segue você</span>
                    )}
                  </span>
                  {u.bio && <span className="connection-bio">{u.bio}</span>}
                </span>
              </ProfileLink>
              {viewer && viewer.id !== u.id && (
                <FollowButton key={`${u.id}-${u.viewerFollows}`} username={u.username} initial={u.viewerFollows} />
              )}
            </li>
          ))}
        </ul>
      )}
      <Pagination page={data.page} totalPages={data.totalPages} hrefFor={(p) => `${base}/${kind}?page=${p}`} />
    </section>
  );
}
