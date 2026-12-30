'use client';

import type { ListSummary, UserSummary } from '@savepoint/shared';
import Link from 'next/link';
import {
  ViewTransition,
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { GameCover } from './GameCover';
import { Skel } from './Skeleton';

type CoverGame = Parameters<typeof GameCover>[0]['game'];

/**
 * Transição da capa: ao clicar num jogo, a capa do card voa até o lugar dela na página do jogo;
 * ao clicar numa lista, as capas do card se abrem na grade da página da lista; ao clicar numa
 * pessoa, o avatar vai até o cabeçalho do perfil.
 *
 * O React liga duas capas pelo nome, que precisa ser único na tela — e o mesmo jogo pode aparecer
 * em vários carrosséis. Por isso só o card clicado recebe o nome, no momento do clique.
 * Sem suporte do navegador, a navegação continua normal, sem animação.
 */
let clickedId: string | null = null;
/** Só o que o avatar precisa: o resto do usuário não vai para o navegador. */
export type AvatarUser = Pick<UserSummary, 'username' | 'displayName' | 'avatarHue'> & { avatarUrl?: string | null };

/** O que está abrindo por um `GameLink`/`ListLink`/`ProfileLink`; qualquer outra forma de navegar o descarta. */
let pending: { game?: CoverGame; list?: ListSummary; user?: AvatarUser } = {};
const listeners = new Set<() => void>();

function setClicked(id: string, target: typeof pending) {
  clickedId = id;
  pending = target;
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined') {
  // Na captura: roda antes do onNavigate do link, que volta a preencher.
  const discard = () => (pending = {});
  for (const event of ['click', 'keydown', 'popstate']) window.addEventListener(event, discard, true);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Prefixo do nome da transição: a mesma capa voa para lugares diferentes conforme o link. */
const GAME = 'capa';
const USER = 'avatar';
const listPrefix = (listId: string) => `lista-${listId}`;

const MorphPrefix = createContext<string | undefined>(undefined);

type LinkProps = Omit<ComponentProps<typeof Link>, 'href'>;

/** Link para a página do jogo cuja capa (`LinkCover`, em qualquer nível dentro dele) voa ao clicar. */
export function GameLink({ game, ...props }: LinkProps & { game: CoverGame }) {
  return <MorphLink {...props} href={`/games/${game.slug}`} prefix={GAME} opening={{ game }} />;
}

/** Link para a página da lista: as capas (`LinkCover`) dentro dele voam ao clicar. */
export function ListLink({ list, ...props }: LinkProps & { list: ListSummary }) {
  return <MorphLink {...props} href={`/lists/${list.id}`} prefix={listPrefix(list.id)} opening={{ list }} />;
}

/** Perfis cujo cabeçalho está na tela: clicar na mesma pessoa ali não tem para onde voar. */
const shownProfiles = new Set<string>();

/** Link para o perfil: o avatar (`MorphItem`) dentro dele voa ao clicar. */
export function ProfileLink({ user, ...props }: LinkProps & { user: AvatarUser }) {
  return <MorphLink {...props} href={`/u/${user.username}`} prefix={USER} opening={{ user }} />;
}

function MorphLink({
  prefix,
  opening,
  children,
  ...props
}: ComponentProps<typeof Link> & { prefix: string; opening: typeof pending }) {
  const id = useId();
  const active = useSyncExternalStore(
    subscribe,
    () => clickedId === id,
    () => false,
  );
  return (
    <Link {...props} onNavigate={() => {
        if (!opening.user || !shownProfiles.has(opening.user.username)) setClicked(id, opening);
      }}>
      <MorphPrefix value={active ? prefix : undefined}>{children}</MorphPrefix>
    </Link>
  );
}

/** Capa dentro de um `GameLink` ou `ListLink`. */
export function LinkCover({ game }: { game: CoverGame }) {
  return (
    <MorphItem slug={game.slug}>
      <GameCover game={game} />
    </MorphItem>
  );
}

/** O que voa dentro de um link; `slug` é o do jogo ou o nome de usuário. */
export function MorphItem({ slug, children }: { slug: string; children: ReactNode }) {
  const prefix = useContext(MorphPrefix);
  return (
    <ViewTransition name={prefix && `${prefix}-${slug}`} share="cover-morph" default="none">
      {children}
    </ViewTransition>
  );
}

/** Destino do voo: envolve a capa da página do jogo. */
export function CoverTarget({ slug, children }: { slug: string; children: ReactNode }) {
  return (
    <ViewTransition name={`${GAME}-${slug}`} share="cover-morph" default="none">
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
  const [game] = useState(() => pending.game);
  if (!game) return <Skel h="auto" r="var(--radius-lg)" style={{ aspectRatio: '3 / 4' }} />;
  return (
    <CoverTarget slug={game.slug}>
      <div className="cover-card-slot">
        <GameCover game={game} eager />
      </div>
    </CoverTarget>
  );
}

/** Item da grade na página da lista: destino do voo das capas do card. */
export function ListItem({
  listId,
  slug,
  index,
  rank,
  children,
}: {
  listId: string;
  slug: string;
  index: number;
  /** Posição mostrada embaixo da capa (listas ranqueadas). */
  rank?: number | null;
  children: ReactNode;
}) {
  // Capa que veio voando não repete a entrada em cascata da grade.
  const [flew] = useState(() => pending.list?.id === listId && pending.list.preview.some((g) => g.slug === slug));
  return (
    <div className={flew ? 'no-stagger' : undefined} style={{ '--i': index } as CSSProperties}>
      <ViewTransition name={`${listPrefix(listId)}-${slug}`} share="cover-morph" default="none">
        {children}
      </ViewTransition>
      {rank != null && <span className="poster-rank">{rank}</span>}
    </div>
  );
}

/** Lista clicada, para o esqueleto da página dela (mesmas regras de `PendingCover`). */
export function usePendingList() {
  const [list] = useState(() => pending.list);
  return list;
}

/** Destino do voo do avatar: o cabeçalho do perfil. */
export function AvatarTarget({ username, children }: { username: string; children: ReactNode }) {
  useEffect(() => {
    shownProfiles.add(username);
    return () => void shownProfiles.delete(username);
  }, [username]);
  return (
    <ViewTransition name={`${USER}-${username}`} share="cover-morph" default="none">
      {children}
    </ViewTransition>
  );
}

/** Pessoa clicada, para o esqueleto do perfil (mesmas regras de `PendingCover`). */
export function usePendingUser() {
  const [user] = useState(() => pending.user);
  return user;
}
