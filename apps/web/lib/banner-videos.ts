/**
 * Trecho do trailer da Steam que toca como banner da página do jogo (escolhidos à mão).
 * `src` é a playlist só de imagem (sem áudio) em 720p. `start`/`end` (segundos) evitam logos e textos.
 */
export type BannerVideoClip = { src: string; start: number; end: number; /** Formato de cinema: tem faixas pretas em cima e embaixo. */ letterbox?: boolean };

export const BANNER_VIDEOS: Record<string, BannerVideoClip> = {
  'hades': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/1145360/312686/b0312c49135823cc34946e98148abfb8da71f0fb/1750627549/hls_264_1_video.m3u8',
    start: 0.5,
    end: 18,
  },
  'hollow-knight': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/367520/89922/b71b6a50e9aa2334fddca8fa2197cb26a3640832/1750517691/hls_264_1_video.m3u8',
    start: 64,
    end: 97,
  },
  'celeste': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/504230/143846/608cb7d60c10278f3107baf57a528e483a7cbc7b/1750539057/hls_264_1_video.m3u8',
    start: 26,
    end: 43,
  },
  'cyberpunk-2077': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/1091500/798578/0d0c54b81225b2b7760d1a99b6c5950cb85a1767/1750617872/hls_264_1_video.m3u8',
    start: 57,
    end: 80,
    letterbox: true,
  },
  'red-dead-redemption-2': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/1174180/254597/faa95c66c77c5e0c75488d220c73e90ef869399b/1750634152/hls_264_1_video.m3u8',
    start: 15,
    end: 25,
    letterbox: true,
  },
};
