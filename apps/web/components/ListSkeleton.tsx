'use client';

import { UserLink } from './bits';
import { ListItem, usePendingList } from './CoverMorph';
import { GameCover } from './GameCover';
import { Skel } from './Skeleton';

/** Capas de esqueleto no máximo: o resto da lista fica abaixo da tela. */
const MAX = 12;

/**
 * Página da lista carregando. Se veio de um card, já mostra o título e as capas dele no lugar
 * final (mesma marcação da página), para as capas voarem sem esperar a API.
 */
export function ListSkeleton() {
  const list = usePendingList();
  const covers = list?.preview ?? [];
  const blanks = Math.max(0, Math.min(MAX, list?.itemCount ?? MAX) - covers.length);

  return (
    <div className="shell" role="status" aria-label="Carregando">
      <header className="list-detail-head">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }} className="muted">
          {list ? <UserLink user={list.user} /> : <Skel w={140} h={22} />}
          {list?.ranked && <span className="tag">Ranking</span>}
        </div>
        {list ? <h1 className="page-title">{list.title}</h1> : <Skel w="50%" h={34} />}
        {list?.description && <p>{list.description}</p>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Skel w={150} h={28} />
        </div>
      </header>
      <div className="section">
        <div className={`grid-posters lg ${list?.ranked ? 'ranked' : ''}`}>
          {list &&
            covers.map((g, i) => (
              <ListItem key={g.id} listId={list.id} slug={g.slug} index={i} rank={list.ranked ? i + 1 : null}>
                <GameCover game={g} eager />
              </ListItem>
            ))}
          {Array.from({ length: blanks }, (_, i) => (
            <Skel key={i} h="auto" style={{ aspectRatio: '3 / 4' }} />
          ))}
        </div>
      </div>
    </div>
  );
}
