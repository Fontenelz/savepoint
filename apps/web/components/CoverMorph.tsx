'use client';

import Link from 'next/link';
import {
  ViewTransition,
  createContext,
  useContext,
  useId,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { GameCover } from './GameCover';
import { Skel } from './Skeleton';

type CoverGame = Parameters<typeof GameCover>[0]['game'];

/**
 * Transição da capa: ao clicar num jogo, a capa do card voa até o lugar dela na página do jogo.
 *
 * O React liga duas capas pelo nome, que precisa ser único na tela — e o mesmo jogo pode aparecer
 * em vários carrosséis. Por isso só o card clicado recebe o nome, no momento do clique.
 * Sem suporte do navegador, a navegação continua normal, sem animação.
 */
let clickedId: string | null = null;
/** Jogo que está abrindo por um `GameLink`; qualquer outra forma de navegar o descarta. */
let pending: CoverGame | null = null;
const listeners = new Set<() => void>();

function setClicked(id: string, game: CoverGame) {
  clickedId = id;
  pending = game;
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  // Na captura: roda antes do onNavigate do GameLink, que volta a preencher.
  const discard = () => (pending = null);
  for (const event of ['click', 'keydown', 'popstate']) window.addEventListener(event, discard, true);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const morphName = (slug: string) => `capa-${slug}`;

const MorphName = createContext<string | undefined>(undefined);

/** Link para a página do jogo cuja capa (`LinkCover`, em qualquer nível dentro dele) voa ao clicar. */
export function GameLink({ game, children, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { game: CoverGame }) {
  const id = useId();
  const active = useSyncExternalStore(
    subscribe,
    () => clickedId === id,
    () => false,
  );
  return (
    <Link {...props} href={`/games/${game.slug}`} onNavigate={() => setClicked(id, game)}>
      <MorphName value={active ? morphName(game.slug) : undefined}>{children}</MorphName>
    </Link>
  );
}

/** Capa dentro de um `GameLink`. */
export function LinkCover({ game }: { game: CoverGame }) {
  return (
    <ViewTransition name={useContext(MorphName)} share="cover-morph" default="none">
      <GameCover game={game} />
    </ViewTransition>
  );
}

/** Destino do voo: envolve a capa da página do jogo. */
export function CoverTarget({ slug, children }: { slug: string; children: ReactNode }) {
  return (
    <ViewTransition name={morphName(slug)} share="cover-morph" default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * Capa no esqueleto da página do jogo: a do card clicado, que já temos, para o voo começar sem
 * esperar a API. Sem clique num card (link direto, texto), fica o esqueleto comum.
 *
 * Não ler a rota aqui (useParams/usePathname): suspende até os dados chegarem, a capa perde o
 * quadro em que a página troca e o voo não acontece.
 */
export function PendingCover() {
  // Lido uma vez, ao montar: cliques durante o carregamento não trocam a capa.
  const [game] = useState(() => pending);
  if (!game) return <Skel h="auto" r="var(--radius-lg)" style={{ aspectRatio: '3 / 4' }} />;
  return (
    <CoverTarget slug={game.slug}>
      <div className="cover-card-slot">
        <GameCover game={game} eager />
      </div>
    </CoverTarget>
  );
}
