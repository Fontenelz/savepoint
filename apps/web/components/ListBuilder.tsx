'use client';

import type { GameSummary } from '@savepoint/shared';
import { AnimatePresence, MotionConfig, Reorder, useDragControls } from 'motion/react';
import { useEffect, useRef, useState, useTransition, type Ref } from 'react';
import { deleteListAction, saveListAction, searchGamesAction } from '@/app/actions';
import { GameCover } from './GameCover';
import { Icon } from './Icon';

/** Editor de listas: busca jogos no catálogo local, reordena e salva. */
export function ListBuilder({
  listId,
  owner,
  initial,
}: {
  listId: string | null;
  owner: string;
  initial: { title: string; description: string; ranked: boolean; games: GameSummary[] };
}) {
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [ranked, setRanked] = useState(initial.ranked);
  const [games, setGames] = useState(initial.games);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<GameSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Busca com debounce de 250 ms
  useEffect(() => {
    clearTimeout(timer.current);
    if (!q.trim()) return setResults([]);
    timer.current = setTimeout(async () => setResults(await searchGamesAction(q)), 250);
    return () => clearTimeout(timer.current);
  }, [q]);

  const add = (g: GameSummary) => {
    if (!games.some((x) => x.id === g.id)) setGames([...games, g]);
    setQ('');
    setResults([]);
  };

  const move = (i: number, d: -1 | 1) => {
    const next = [...games];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setGames(next);
  };

  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startSave(async () => {
          const res = await saveListAction(listId, {
            title,
            description: description || null,
            ranked,
            gameIds: games.map((g) => g.id),
          });
          if (res && !res.ok) setError(res.error);
        });
      }}
    >
      {error && <div className="form-error full">{error}</div>}
      <label className="field full">
        <span>Nome da lista</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80} placeholder="Ex.: Jogos pra zerar no fim de semana" />
      </label>
      <label className="field full">
        <span>Descrição</span>
        <textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} style={{ minHeight: 80 }} />
      </label>
      <label className="check full">
        <input type="checkbox" checked={ranked} onChange={(e) => setRanked(e.target.checked)} />
        Lista ranqueada (mostra a posição de cada jogo)
      </label>

      <div className="field full search-pop">
        <span>Adicionar jogos</span>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar no catálogo…" aria-label="Buscar jogo para adicionar" />
        {results.length > 0 && (
          <div className="search-results" role="listbox">
            {results.map((g) => (
              <button key={g.id} type="button" onClick={() => add(g)} role="option" aria-selected={false}>
                <GameCover game={g} />
                <span>
                  <strong>{g.title}</strong> <span className="muted">{g.releaseYear}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {games.length === 0 && <div className="empty full">Nenhum jogo ainda. Busque acima para adicionar.</div>}
      <MotionConfig reducedMotion="user">
        <Reorder.Group as="div" axis="y" values={games} onReorder={setGames} className="builder-list full">
          <AnimatePresence initial={false} mode="popLayout">
            {games.map((g, i) => (
              <BuilderItem
                key={g.id}
                game={g}
                rank={ranked ? i + 1 : null}
                onMove={(d) => move(i, d)}
                onRemove={() => setGames((prev) => prev.filter((x) => x.id !== g.id))}
              />
            ))}
          </AnimatePresence>
        </Reorder.Group>
      </MotionConfig>

      <div className="full" style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
        <button className="btn btn-primary btn-lg" disabled={saving}>
          {saving ? 'Salvando…' : listId ? 'Salvar alterações' : 'Criar lista'}
        </button>
        {listId && (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ color: 'var(--heart)' }}
            onClick={() => {
              if (!confirm('Excluir esta lista?')) return;
              startSave(async () => {
                const res = await deleteListAction(listId, owner);
                if (res && !res.ok) setError(res.error);
              });
            }}
          >
            <Icon name="trash" size={14} /> Excluir lista
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * Um jogo no editor. Arrasta pela alça (no celular a rolagem continua livre no resto do item);
 * subir/descer/remover continuam nos botões. Trocar de lugar, entrar e sair são animados (Motion).
 */
function BuilderItem({
  ref,
  game,
  rank,
  onMove,
  onRemove,
}: {
  ref?: Ref<HTMLDivElement>;
  game: GameSummary;
  rank: number | null;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
}) {
  const drag = useDragControls();
  return (
    <Reorder.Item
      ref={ref}
      as="div"
      value={game}
      dragListener={false}
      dragControls={drag}
      className="builder-item"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
      whileDrag={{ scale: 1.02, boxShadow: '0 12px 30px rgb(0 0 0 / 0.45)', zIndex: 2 }}
      transition={{ type: 'spring', visualDuration: 0.3, bounce: 0.2 }}
    >
      <button
        type="button"
        className="grip"
        aria-label={`Arrastar ${game.title}`}
        onPointerDown={(e) => {
          e.preventDefault();
          drag.start(e);
        }}
      >
        <Icon name="grip" size={16} />
      </button>
      <span className="rank">{rank ?? '•'}</span>
      <GameCover game={game} />
      <div>
        <strong>{game.title}</strong> <span className="muted">{game.releaseYear}</span>
      </div>
      <div className="ctrl">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onMove(-1)} aria-label="Subir">
          <Icon name="up" size={14} />
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onMove(1)} aria-label="Descer">
          <Icon name="down" size={14} />
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRemove} aria-label="Remover">
          <Icon name="x" size={14} />
        </button>
      </div>
    </Reorder.Item>
  );
}
