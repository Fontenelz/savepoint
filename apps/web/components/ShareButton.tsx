'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { fetchImageFile, shareImageFile, shareLink } from '@/lib/share';
import { Icon } from './Icon';

type Story = { path: string; fileName: string };
/** Imagem gerada pelo site que o menu oferece para compartilhar/baixar. */
export type ShareImage = Story & { label: string };

/**
 * Botão "Compartilhar" (review, lista): menu nativo no celular, cópia do link no desktop.
 * `compact`: só o ícone, no rodapé do card de review (mesmo estilo da curtida).
 * `story`: o ícone abre um menu com "Compartilhar link" e "Imagem para Stories".
 * `images`: o mesmo menu com várias imagens (ex.: lista na horizontal e para os Stories).
 */
export function ShareButton({
  path,
  compact = false,
  story,
  images,
}: {
  path: string;
  compact?: boolean;
  story?: Story;
  images?: ShareImage[];
}) {
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 2200);
    return () => clearTimeout(t);
  }, [feedback]);

  async function onClick() {
    const res = await shareLink(path);
    if (res === 'copied') setFeedback(compact ? 'Copiado ✓' : 'Link copiado ✓');
    else if (res === 'error') setFeedback('Não foi possível copiar');
  }

  if (images?.length) return <ShareMenu path={path} images={images} compact={compact} />;
  if (story) return <ShareMenu path={path} images={[{ ...story, label: 'Imagem para Stories' }]} compact />;

  if (compact) {
    return (
      // Sem texto no retorno: o ícone vira ✓ e a largura não muda (o rodapé do card é apertado no celular).
      <button
        type="button"
        className="like-btn share-compact"
        onClick={onClick}
        title={feedback ?? 'Compartilhar'}
        aria-label={feedback ?? 'Compartilhar review'}
      >
        <Icon name={feedback === 'Copiado ✓' ? 'check' : 'share'} size={13} />
      </button>
    );
  }

  return (
    <button type="button" className="btn btn-sm" onClick={onClick} aria-live="polite">
      <Icon name="share" size={13} /> {feedback ?? 'Compartilhar'}
    </button>
  );
}

/** Compartilhar que abre um menu: o link ou uma das imagens geradas. */
function ShareMenu({ path, images, compact }: { path: string; images: ShareImage[]; compact: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const files = useRef(new Map<string, Promise<File>>());
  const panelId = useId();

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 2200);
    return () => clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    if (!open) return;
    // A imagem já começa a ser gerada ao abrir o menu: o menu de compartilhar do celular só abre
    // logo depois do toque, e gerar a imagem na hora pode passar desse prazo.
    for (const img of images) {
      if (files.current.has(img.path)) continue;
      const p = fetchImageFile(img.path, img.fileName);
      files.current.set(img.path, p);
      p.catch(() => {
        if (files.current.get(img.path) === p) files.current.delete(img.path);
      });
    }
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, images]);

  async function onLink() {
    setOpen(false);
    const res = await shareLink(path);
    if (res === 'copied') setFeedback('Link copiado ✓');
    else if (res === 'error') setFeedback('Não foi possível copiar');
  }

  async function onImage(img: ShareImage) {
    setBusy(img.path);
    try {
      const p = files.current.get(img.path) ?? fetchImageFile(img.path, img.fileName);
      files.current.set(img.path, p);
      if ((await shareImageFile(await p)) === 'downloaded') setFeedback('Imagem baixada ✓');
    } catch {
      files.current.delete(img.path);
      setFeedback('Não foi possível gerar a imagem');
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }

  return (
    <div className={`menu share-menu ${open ? 'open' : ''}`} ref={root}>
      {compact ? (
        <button
          ref={trigger}
          type="button"
          className="like-btn share-compact"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          title={feedback ?? 'Compartilhar'}
          aria-label={feedback ?? 'Compartilhar'}
        >
          <Icon name={feedback?.endsWith('✓') ? 'check' : 'share'} size={13} />
        </button>
      ) : (
        <button
          ref={trigger}
          type="button"
          className="btn btn-sm"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          aria-live="polite"
        >
          <Icon name="share" size={13} /> {feedback ?? 'Compartilhar'}
        </button>
      )}
      {open && (
        <div className="menu-panel share-menu-panel" id={panelId} role="menu">
          <button type="button" role="menuitem" onClick={onLink}>
            <Icon name="share" size={14} /> Compartilhar link
          </button>
          {images.map((img) => (
            <button key={img.path} type="button" role="menuitem" onClick={() => onImage(img)} disabled={busy !== null}>
              <Icon name="download" size={14} /> {busy === img.path ? 'Gerando imagem…' : img.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
