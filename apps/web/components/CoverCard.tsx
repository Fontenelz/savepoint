'use client';

import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CoverTarget } from './CoverMorph';
import { GameCover } from './GameCover';
import { Icon } from './Icon';

type CoverGame = Parameters<typeof GameCover>[0]['game'];

/** Verso da carta: ficha do jogo e números da comunidade (dados públicos da página). */
export type CardBack = {
  developer: string | null;
  summary: string | null;
  genres: string[];
  platforms: string[];
  avgHours: string | null;
  rating: string | null;
  ratingCount: number;
  played: number;
  completed: number;
  likes: number;
  lists: number;
};

const spring = { type: 'spring', visualDuration: 0.45, bounce: 0.2 } as const;

/**
 * Capa da página do jogo como "carta colecionável": ao clicar, ela voa da página para o centro da
 * tela (layoutId do Motion), inclina em 3D seguindo o mouse com um brilho holográfico e, clicada,
 * gira para mostrar o verso. Esc, clique fora ou o X devolvem a carta ao lugar.
 * Com "reduzir movimento" no sistema, abre e vira sem animação (MotionConfig reducedMotion="user").
 */
export function CoverCard({ game, back }: { game: CoverGame; back: CardBack }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = `cover-card-${game.slug}`;

  useEffect(() => setMounted(true), []);

  const close = () => {
    setOpen(false);
    // Devolve o foco à capa depois que ela voltar para o lugar.
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  };

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={id}>
        <CoverTarget slug={game.slug}>
          <div className="cover-card-slot">
            {!open && (
              <motion.button
                ref={trigger}
                type="button"
                layoutId={id}
                transition={spring}
                className="cover-card-trigger"
                onClick={() => setOpen(true)}
                aria-label={`Ver a carta de ${game.title}`}
                aria-haspopup="dialog"
              >
                <GameCover game={game} eager />
              </motion.button>
            )}
          </div>
        </CoverTarget>
        {mounted &&
          createPortal(
            <AnimatePresence>{open && <CardModal key="modal" id={id} game={game} back={back} onClose={close} />}</AnimatePresence>,
            document.body,
          )}
      </LayoutGroup>
    </MotionConfig>
  );
}

function CardModal({ id, game, back, onClose }: { id: string; game: CoverGame; back: CardBack; onClose: () => void }) {
  const [flipped, setFlipped] = useState(false);
  const card = useRef<HTMLButtonElement>(null);

  // Inclinação 3D e brilho seguem o ponteiro (só mouse/caneta; no toque a carta fica reta).
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(py, [0, 1], [10, -10]), { stiffness: 200, damping: 20 });
  const rotateY = useSpring(useTransform(px, [0, 1], [-14, 14]), { stiffness: 200, damping: 20 });
  const shineX = useTransform(px, [0, 1], ['0%', '100%']);
  const shineY = useTransform(py, [0, 1], ['0%', '100%']);
  const shine = useMotionTemplate`radial-gradient(circle at ${shineX} ${shineY}, rgb(255 255 255 / 0.35), transparent 55%)`;

  useEffect(() => {
    card.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      root.style.overflow = overflow;
    };
  }, [onClose]);

  const onMove = (e: ReactPointerEvent) => {
    if (e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
  };

  return (
    <motion.div
      className="card-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={onClose}
    >
      <div className="card-stage" role="dialog" aria-modal="true" aria-label={`Carta de ${game.title}`}>
        <motion.button
          ref={card}
          type="button"
          layoutId={id}
          transition={spring}
          className="card3d"
          style={{ rotateX, rotateY }}
          onPointerMove={onMove}
          onPointerLeave={reset}
          onClick={(e) => {
            e.stopPropagation();
            setFlipped((f) => !f);
          }}
          aria-label={flipped ? 'Virar para a capa' : 'Virar a carta'}
          aria-pressed={flipped}
        >
          <motion.span
            className="card3d-inner"
            initial={false}
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ type: 'spring', visualDuration: 0.6, bounce: 0.25 }}
          >
            <span className="card3d-face card3d-front">
              <GameCover game={game} />
              <motion.span className="card3d-shine" style={{ background: shine }} aria-hidden />
            </span>
            <span className="card3d-face card3d-back" aria-hidden={!flipped}>
              <CardBackFace game={game} back={back} />
              <motion.span className="card3d-shine" style={{ background: shine }} aria-hidden />
            </span>
          </motion.span>
        </motion.button>

        <motion.p
          className="card-hint"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.3 } }}
          exit={{ opacity: 0 }}
        >
          {flipped ? 'Clique para ver a capa' : 'Clique na carta para virar'}
        </motion.p>
      </div>
      <button
        type="button"
        className="card-close"
        aria-label="Fechar"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <Icon name="x" size={18} />
      </button>
    </motion.div>
  );
}

function CardBackFace({ game, back }: { game: CoverGame; back: CardBack }) {
  const stats: [string, ReactNode][] = [
    ['Nota', back.rating ? <><Icon name="star" size={13} fill /> {back.rating}</> : '—'],
    ['Jogaram', String(back.played)],
    ['Zeraram', String(back.completed)],
    ['Para zerar', back.avgHours ?? '—'],
    ['Curtidas', String(back.likes)],
    ['Em listas', String(back.lists)],
  ];
  return (
    <span className="card-back">
      <span className="card-back-head">
        <span className="card-back-title">{game.title}</span>
        <span className="card-back-sub">
          {[game.releaseYear, back.developer].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="card-back-stats">
        {stats.map(([k, v]) => (
          <span key={k} className="card-back-stat">
            <span className="card-back-value">{v}</span>
            <span className="card-back-label">{k}</span>
          </span>
        ))}
      </span>
      {back.genres.length > 0 && (
        <span className="card-back-chips">
          {back.genres.slice(0, 4).map((g) => (
            <span key={g} className="chip">
              {g}
            </span>
          ))}
        </span>
      )}
      {back.summary && <span className="card-back-summary">{back.summary}</span>}
      {back.platforms.length > 0 && <span className="card-back-platforms">{back.platforms.join(' · ')}</span>}
      <span className="card-back-foot">
        savepoint
        {back.ratingCount > 0 && (
          <span>
            {back.ratingCount} {back.ratingCount === 1 ? 'nota' : 'notas'}
          </span>
        )}
      </span>
    </span>
  );
}
