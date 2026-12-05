import type {
  FeedPage,
  FeedTab,
  HomeData,
  UserSummary,
} from "@savepoint/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, Empty } from "@/components/bits";
import { FeedList } from "@/components/FeedList";
import { FollowButton } from "@/components/FollowButton";
import { api } from "@/lib/api";
import { getViewer } from "@/lib/session";
import { toUserSummary } from "@/lib/user";

// Conteúdo dinâmico e pessoal: fora da busca.
export const metadata: Metadata = {
  title: "Feed",
  robots: { index: false, follow: false },
};

const TABS: { id: FeedTab; label: string }[] = [
  { id: "for-you", label: "Para você" },
  { id: "following", label: "Seguindo" },
];

export default async function FeedPageRoute({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const viewer = await getViewer();
  const { tab: rawTab } = await searchParams;
  const tab: FeedTab = rawTab === "following" ? "following" : "for-you";
  // Para o componente cliente vai só o resumo público (sem e-mail).
  const me = toUserSummary(viewer);
  const [feed, suggestions, top] = await Promise.all([
    tab === "following" && !viewer ? null : api<FeedPage>(`/feed?tab=${tab}`),
    viewer
      ? api<(UserSummary & { bio: string | null })[]>("/me/suggestions")
      : Promise.resolve([]),
    // Mesmo "em alta" da home; se falhar, a caixa só não aparece (o feed não depende dela).
    api<HomeData>("/home")
      .then((h) => h.trending.slice(0, 5))
      .catch(() => []),
  ]);

  return (
    <div className="shell">
      <div className="page-head feed-head">
        <h1 className="page-title">Feed</h1>
      </div>
      <nav className="feed-tabs" aria-label="Abas do feed">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "for-you" ? "/feed" : `/feed?tab=${t.id}`}
            aria-current={t.id === tab ? "page" : undefined}
            replace
            scroll={false}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="two-col">
        <section className="section feed-main">
          {!feed ? (
            <Empty title="Entre para ver quem você segue">
              <p>
                <Link
                  href="/login?next=/feed?tab=following"
                  style={{ color: "var(--accent)" }}
                >
                  Entre
                </Link>{" "}
                ou{" "}
                <Link href="/register" style={{ color: "var(--accent)" }}>
                  crie uma conta
                </Link>{" "}
                para montar o seu feed.
              </p>
            </Empty>
          ) : feed.items.length === 0 ? (
            <Empty
              title={
                tab === "following"
                  ? "Ninguém que você segue postou ainda"
                  : "Nada por aqui ainda"
              }
            >
              <p>
                {tab === "following"
                  ? "Siga algumas pessoas para ver as reviews e os checkpoints delas."
                  : "Assim que a comunidade registrar algo, aparece aqui."}
              </p>
            </Empty>
          ) : (
            // key: trocar de aba recomeça a lista (outro cursor).
            <FeedList
              key={tab}
              tab={tab}
              initialItems={feed.items}
              initialCursor={feed.nextCursor}
              viewer={me}
            />
          )}
        </section>
        <aside className="section feed-side">
          {viewer && (
            <section className="side-box">
              <h2>Quem seguir</h2>
              {suggestions.length === 0 ? (
                <p className="muted">Você já segue todo mundo por aqui. 👀</p>
              ) : (
                <div className="side-follow">
                  {suggestions.map((u) => (
                    <div key={u.id} className="side-follow-row">
                      <Avatar user={u} size={36} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Link
                          href={`/u/${u.username}`}
                          style={{ fontWeight: 600 }}
                        >
                          {u.displayName}
                        </Link>
                        <div
                          className="muted"
                          style={{
                            fontSize: 12,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {u.bio}
                        </div>
                      </div>
                      <FollowButton username={u.username} initial={false} />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          {top.length > 0 && (
            <section className="side-box">
              <h2>Top 5 em alta</h2>
              <ol className="side-top">
                {top.map((g, i) => (
                  <li key={g.id}>
                    <Link href={`/games/${g.slug}`}>
                      <span className="side-top-meta">
                        {i + 1} ·{" "}
                        {[g.genre, "Em alta"].filter(Boolean).join(" · ")}
                      </span>
                      <b>{g.title}</b>
                      {(g.releaseYear || g.developer) && (
                        <span className="side-top-meta">
                          {[g.releaseYear, g.developer]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ol>
              <Link href="/games" className="side-more">
                Mostrar mais
              </Link>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
