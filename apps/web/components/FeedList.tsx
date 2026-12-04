'use client';

import type { FeedItem, FeedTab, UserSummary } from '@savepoint/shared';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { loadFeedAction } from '@/app/actions';
import { FeedCard } from './FeedCard';

/**
 * Lista do feed com rolagem infinita: quando o fim da lista chega perto da tela, busca a próxima
 * página pela Server Action (o navegador nunca fala direto com a API).
 */
export function FeedList({
  tab,
  initialItems,
  initialCursor,
  viewer,
}: {
  tab: FeedTab;
  initialItems: FeedItem[];
  initialCursor: string | null;
  /** Quem está logado (curtir/responder; foto na caixa de resposta). */
  viewer: UserSummary | null;
}) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const loadMore = useCallback(() => {
    if (!cursor || busy.current) return;
    busy.current = true;
    setError(null);
    start(async () => {
      const res = await loadFeedAction(tab, cursor);
      busy.current = false;
      if (!res.ok) return setError(res.error);
      // Sem repetir: um item que já está na tela (ex.: publicado durante a rolagem) é ignorado.
      setItems((prev) => {
        const seen = new Set(prev.map((i) => `${i.type}:${i.id}`));
        return [...prev, ...res.data.items.filter((i) => !seen.has(`${i.type}:${i.id}`))];
      });
      setCursor(res.data.nextCursor);
    });
  }, [cursor, tab]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !cursor) return;
    // Começa a buscar um pouco antes do fim (600px), para a rolagem não "bater" no final.
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && loadMore(), { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [cursor, loadMore]);

  return (
    <div className="feed-list">
      {items.map((item) => (
        <FeedCard key={`${item.type}:${item.id}`} item={item} viewer={viewer} />
      ))}
      <div ref={sentinel} className="feed-end" aria-live="polite">
        {error ? (
          <>
            <span className="form-error">{error}</span>{' '}
            <button type="button" className="btn btn-ghost btn-sm" onClick={loadMore}>
              Tentar de novo
            </button>
          </>
        ) : cursor ? (
          pending && <span className="muted">Carregando…</span>
        ) : (
          items.length > 0 && <span className="muted">Você chegou ao fim. 🎮</span>
        )}
      </div>
    </div>
  );
}
