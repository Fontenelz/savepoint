'use client';

import { useEffect, useRef, useState } from 'react';
import type { BannerVideoClip } from '@/lib/banner-videos';
import { Icon } from './Icon';

/** Só em tela larga, sem "menos animação" e sem economia de dados. */
function videoAllowed() {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  return !saveData && matchMedia('(min-width: 761px) and (prefers-reduced-motion: no-preference)').matches;
}

/**
 * Trecho mudo do trailer, em loop, por cima do banner. A imagem continua embaixo: aparece antes de o
 * vídeo carregar e é o que fica se ele falhar. Pausa fora da tela, com a aba escondida ou pelo botão.
 */
export function BannerVideo({ src, start, end, letterbox }: BannerVideoClip) {
  const ref = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  useEffect(() => {
    const video = ref.current;
    if (!video || !videoAllowed()) return;
    let disposed = false;
    let visible = true;
    let destroy = () => {};

    const sync = () => {
      if (visible && !document.hidden && !pausedRef.current) video.play().catch(() => {});
      else video.pause();
    };
    const onTime = () => {
      if (video.currentTime >= end) video.currentTime = start;
    };
    const onPlaying = () => setReady(true);
    const fail = () => {
      setReady(false);
      destroy();
    };

    const load = async () => {
      const { default: Hls } = await import('hls.js/light');
      if (disposed) return;
      if (Hls.isSupported()) {
        const hls = new Hls({ startPosition: start, maxBufferLength: 8, maxMaxBufferLength: 8 });
        destroy = () => hls.destroy();
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) fail();
        });
        hls.loadSource(src);
        hls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        // Safari do iPhone/iPad: toca HLS sozinho.
        video.src = `${src}#t=${start}`;
        destroy = () => {
          video.removeAttribute('src');
          video.load();
        };
      } else return;
      sync();
    };

    // Depois da página: o vídeo nunca disputa a rede com o conteúdo.
    const begin = () => void load().catch(fail);
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    seen.observe(video);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', sync);
    video.addEventListener('error', fail);
    document.addEventListener('visibilitychange', sync);
    return () => {
      disposed = true;
      window.removeEventListener('load', begin);
      seen.disconnect();
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', sync);
      video.removeEventListener('error', fail);
      document.removeEventListener('visibilitychange', sync);
      destroy();
    };
  }, [src, start, end]);

  const toggle = () => {
    pausedRef.current = !paused;
    setPaused(!paused);
    if (paused) ref.current?.play().catch(() => {});
    else ref.current?.pause();
  };

  return (
    <>
      <video ref={ref} className={`backdrop-img backdrop-video ${letterbox ? 'is-letterbox' : ''} ${ready ? 'is-ready' : ''}`} muted playsInline preload="none" aria-hidden tabIndex={-1} />
      {ready && (
        <button type="button" className="backdrop-toggle" onClick={toggle} aria-label={paused ? 'Tocar vídeo do banner' : 'Pausar vídeo do banner'}>
          <Icon name={paused ? 'play' : 'pause'} size={16} />
        </button>
      )}
    </>
  );
}
