'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { fetchImageFile, shareImageFile, shareLink } from '@/lib/share';
import { Icon } from './Icon';

type Story = { path: string; fileName: string };

/**
 * Botão "Compartilhar" (review, lista): menu nativo no celular, cópia do link no desktop.
 * `compact`: só o ícone, no rodapé do card de review (mesmo estilo da curtida).
 * `story`: o ícone abre um menu com "Compartilhar link" e "Imagem para Stories".
 */
export function ShareButton({ path, compact = false, story }: { path: string; compact?: boolean; story?: Story }) {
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

  if (story) return <ShareMenu path={path} story={story} />;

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

/** Ícone de compartilhar que abre um menu: link ou imagem para os Stories. */
function ShareMenu({ path, story }: { path: string; story: Story }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const file = useRef<Promise<File> | null>(null);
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
    if (!file.current) {
      const p = fetchImageFile(story.path, story.fileName);
      file.current = p;
      p.catch(() => {
        if (file.current === p) file.current = null;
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
  }, [open, story.path, story.fileName]);

  async function onLink() {
    setOpen(false);
    const res = await shareLink(path);
    if (res === 'copied') setFeedback('Link copiado ✓');
    else if (res === 'error') setFeedback('Não foi possível copiar');
  }

  async function onStory() {
    setBusy(true);
    try {
      const p = file.current ?? fetchImageFile(story.path, story.fileName);
      file.current = p;
      if ((await shareImageFile(await p)) === 'downloaded') setFeedback('Imagem baixada ✓');
    } catch {
      file.current = null;
      setFeedback('Não foi possível gerar a imagem');
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  return (
    <div className={`menu share-menu ${open ? 'open' : ''}`} ref={root}>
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
      {open && (
        <div className="menu-panel share-menu-panel" id={panelId} role="menu">
          <button type="button" role="menuitem" onClick={onLink}>
            <Icon name="share" size={14} /> Compartilhar link
          </button>
          <button type="button" role="menuitem" onClick={onStory} disabled={busy}>
            <Icon name="download" size={14} /> {busy ? 'Gerando imagem…' : 'Imagem para Stories'}
          </button>
        </div>
      )}
    </div>
  );
}
