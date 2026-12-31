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
  'counter-strike-2': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/730/607867/ed6e0afecb45c615095cf8d84cec9d31659a3cc7/1748810722/hls_264_1_video.m3u8',
    start: 29.2,
    end: 40.3,
  },
  'grand-theft-auto-v': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/271590/21920/6ef5f774317586114abbeb46b00b4f1ecb3385dd/1751268727/hls_264_0_video.m3u8',
    start: 6.6,
    end: 24.9,
    letterbox: true,
  },
  'pubg-battlegrounds': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/578080/1309225277/08ba54c8ba10768fa42079088e766a37ae14b242/1758181273/hls_264_1_video.m3u8',
    start: 57.6,
    end: 69.4,
  },
  'tom-clancy-s-rainbow-six-siege': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/359550/715727017/613526ece4cf3443c94387c693a2b44a1b31f8a0/1788250020/hls_264_1_video.m3u8',
    start: 1.5,
    end: 33.2,
  },
  'terraria': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/105600/284912/418f39cf00388fbdd8efcdc81e05c19c410dfb6d/1750498447/hls_264_1_video.m3u8',
    start: 34.4,
    end: 40.7,
  },
  'stardew-valley': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/413150/336433/0058de516bf7c46986ba1e81172ffd3c2ca6cad7/1750527541/hls_264_1_video.m3u8',
    start: 18.2,
    end: 35.6,
  },
  'the-witcher-3-wild-hunt': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/292030/1059466150/127500382e99bd869888f1cc3155aca88ca03c2b/1787925174/hls_264_1_video.m3u8',
    start: 32.8,
    end: 37.8,
    letterbox: true,
  },
  'elden-ring': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/1245620/442824/a3bab1a4bce2217b8a62606d4d7398cf739a5dab/1750650436/hls_264_1_video.m3u8',
    start: 54.6,
    end: 84,
  },
  'among-us': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/945360/528132/fc1a92c9ff1e4ec24d9a71a880db04f59c0e3ce0/1750599423/hls_264_1_video.m3u8',
    start: 19.3,
    end: 44.8,
  },
  'ark-survival-evolved': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/346110/43836/0733ca7ea4dad31e967a21ed0600503e39fbbbd6/1750513297/hls_264_1_video.m3u8',
    start: 46.3,
    end: 73.4,
  },
  'rocket-league': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/252950/1639996300/b675c8c00be8662f5f9fb2b2de4cd4bb51618f14/1789681434/hls_264_1_video.m3u8',
    start: 34,
    end: 43.8,
  },
  'hollow-knight-silksong': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/1030300/970174968/f2c514c96548048dd1dca6ef500877916b75fe5a/1755841475/hls_264_1_video.m3u8',
    start: 69.3,
    end: 78,
  },
  'don-t-starve-together': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/322330/849256590/5b5b7407a35a55979420632d9d30a1fe7d542379/1758213399/hls_264_1_video.m3u8',
    start: 1,
    end: 23.8,
  },
  'subnautica': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/264710/143714/5edf88beb952621c411bb168a9b08c9e7ef51637/1750490625/hls_264_1_video.m3u8',
    start: 27.2,
    end: 47.8,
    letterbox: true,
  },
  'monster-hunter-world': {
    src: 'https://video.akamai.steamstatic.com/store_trailers/582010/249524/568b8611f1673daf4869a88dc439a324df285bae/1750555035/hls_264_1_video.m3u8',
    start: 140.2,
    end: 150.3,
  },
};
