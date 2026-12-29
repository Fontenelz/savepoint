import Link from 'next/link';
import { Suspense } from 'react';
import { getViewer } from '@/lib/session';
import { Icon } from './Icon';
import { LogoFlag } from './LogoFlag';
import { MobileDrawer } from './MobileDrawer';
import { NotificationBell } from './NotificationBell';
import { QuickLog } from './QuickLog';
import { SteamHeaderLink } from './SteamHeaderLink';
import { UserMenu } from './UserMenu';

export { LogoFlag };

export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="Savepoint — início">
      <LogoFlag />
      Savepoint
    </Link>
  );
}

/**
 * Cabeçalho. A moldura (logo, menu, busca) é igual para todos e entra na casca estática da página;
 * só as partes que dependem de quem está logado leem o cookie, cada uma no seu <Suspense>.
 */
export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="shell">
        <Suspense
          fallback={
            <div className="drawer">
              <span className="drawer-trigger" aria-hidden />
            </div>
          }
        >
          <HeaderDrawer />
        </Suspense>
        <Logo />
        <nav className="nav" aria-label="Principal">
          <Link href="/games">Jogos</Link>
          <Link href="/ranking">Ranking</Link>
          <Link href="/lists">Listas</Link>
          <Suspense fallback={null}>
            <HeaderFeedLink />
          </Suspense>
        </nav>
        <form action="/games" className="header-search" role="search">
          <Icon name="search" size={14} />
          <input name="q" placeholder="Buscar jogos…" aria-label="Buscar jogos" />
        </form>
        <div className="header-user">
          <Suspense fallback={null}>
            <HeaderUser />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

/** Os menus são componentes cliente: o e-mail não precisa ir para o navegador. */
async function clientViewer() {
  const full = await getViewer();
  return full ? (({ email: _email, ...rest }) => rest)(full) : null;
}

async function HeaderDrawer() {
  return <MobileDrawer viewer={await clientViewer()} />;
}

async function HeaderFeedLink() {
  return (await getViewer()) ? <Link href="/feed">Feed</Link> : null;
}

async function HeaderUser() {
  const viewer = await clientViewer();
  return viewer ? (
    <>
      {/* === false: sem a informação (API antiga), não mostra. */}
      {viewer.steamLinked === false && <SteamHeaderLink />}
      <QuickLog />
      <NotificationBell unread={viewer.unreadNotifications ?? 0} />
      <UserMenu viewer={viewer} />
    </>
  ) : (
    <>
      <Link href="/login" className="btn btn-ghost btn-sm header-login">
        Entrar
      </Link>
      <Link href="/register" className="btn btn-primary btn-sm">
        Criar conta
      </Link>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell">
        <span>
          <strong style={{ color: 'var(--text-2)' }}>savepoint</strong> — seu diário de jogos. Projeto de portfólio.
          {' '}
          <span className="footer-credits">
            Dados de jogos:{' '}
            <a href="https://rawg.io" target="_blank" rel="noreferrer">
              RAWG
            </a>
            , IGDB e Steam.
          </span>
        </span>
        <nav>
          <Link href="/games">Catálogo</Link>
          <Link href="/lists">Listas</Link>
          <Link href="/games/new">Cadastrar jogo</Link>
        </nav>
      </div>
    </footer>
  );
}
