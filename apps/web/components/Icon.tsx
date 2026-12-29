import type { PlayStatus } from '@savepoint/shared';
import {
  ArrowCounterClockwise,
  ArrowDown,
  ArrowSquareOut,
  ArrowUp,
  Bell,
  BookmarkSimple,
  CalendarBlank,
  CaretLeft,
  ChatCircle,
  Check,
  Clock,
  DotsSixVertical,
  DotsThree,
  DownloadSimple,
  Export,
  Eye,
  Flag,
  FloppyDisk,
  GameController,
  Heart,
  Infinity as InfinityIcon,
  ListBullets,
  Lock,
  MagnifyingGlass,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Pulse,
  Star,
  TextAlignLeft,
  Trash,
  Trophy,
  User,
  Warning,
  X,
} from '@phosphor-icons/react/ssr';
import type { Icon as PhosphorIcon } from '@phosphor-icons/react';

/**
 * Ícones do site (Phosphor Icons). Os nomes antigos continuam valendo: cada um aponta para o
 * equivalente do Phosphor. O ponto de entrada `/ssr` funciona em Server e Client Components.
 */
const ICONS = {
  heart: Heart,
  bookmark: BookmarkSimple,
  play: Play,
  pause: Pause,
  check: Check,
  trophy: Trophy,
  x: X,
  infinity: InfinityIcon,
  plus: Plus,
  list: ListBullets,
  clock: Clock,
  star: Star,
  search: MagnifyingGlass,
  replay: ArrowCounterClockwise,
  text: TextAlignLeft,
  gamepad: GameController,
  user: User,
  edit: PencilSimple,
  trash: Trash,
  up: ArrowUp,
  down: ArrowDown,
  external: ArrowSquareOut,
  eye: Eye,
  pulse: Pulse,
  download: DownloadSimple,
  chat: ChatCircle,
  share: Export,
  save: FloppyDisk,
  flag: Flag,
  more: DotsThree,
  grip: DotsSixVertical,
  bell: Bell,
  back: CaretLeft,
  lock: Lock,
  calendar: CalendarBlank,
  warning: Warning,
} satisfies Record<string, PhosphorIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 16,
  fill = false,
  className,
}: {
  name: IconName;
  size?: number;
  fill?: boolean;
  className?: string;
}) {
  const Ico = ICONS[name];
  // Traço "bold" do Phosphor: o mais próximo da espessura dos ícones antigos em tamanhos pequenos.
  return <Ico size={size} weight={fill ? 'fill' : 'bold'} aria-hidden="true" className={className} />;
}

export const STATUS_ICON: Record<PlayStatus, IconName> = {
  BACKLOG: 'bookmark',
  PLAYING: 'play',
  PAUSED: 'pause',
  COMPLETED: 'check',
  MASTERED: 'trophy',
  DROPPED: 'x',
  ENDLESS: 'infinity',
};

export const STATUS_COLOR: Record<PlayStatus, string> = {
  BACKLOG: 'var(--st-backlog)',
  PLAYING: 'var(--st-playing)',
  PAUSED: 'var(--st-paused)',
  COMPLETED: 'var(--st-completed)',
  MASTERED: 'var(--st-mastered)',
  DROPPED: 'var(--st-dropped)',
  ENDLESS: 'var(--st-endless)',
};
