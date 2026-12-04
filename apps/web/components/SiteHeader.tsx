import type { Viewer } from '@savepoint/shared';
import Link from 'next/link';
import { Icon } from './Icon';
import { LogoFlag } from './LogoFlag';
import { MobileDrawer } from './MobileDrawer';
import { QuickLog } from './QuickLog';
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

export function SiteHeader({ viewer: full }: { viewer: Viewer | null }) {
  // Os menus são componentes cliente: o e-mail não precisa ir para o navegador.
  const viewer = full ? (({ email: _email, ...rest }) => rest)(full) : null;
  return (
    <header className="site-header">
      <div className="shell">
        <MobileDrawer viewer={viewer} />
        <Logo />
        <nav className="nav" aria-label="Principal">
          <Link href="/games">Jogos</Link>
          <Link href="/ranking">Ranking</Link>
          <Link href="/lists">Listas</Link>
          {viewer && <Link href="/feed">Feed</Link>}
        </nav>
        <form action="/games" className="header-search" role="search">
          <Icon name="search" size={14} />
          <input name="q" placeholder="Buscar jogos…" aria-label="Buscar jogos" />
        </form>
        <div className="header-user">
          {viewer ? (
            <>
              <QuickLog />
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
          )}
        </div>
      </div>
    </header>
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
