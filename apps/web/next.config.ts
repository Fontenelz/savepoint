import type { NextConfig } from 'next';

const apiOrigin = new URL(process.env.API_URL ?? 'http://localhost:3333/api').origin;

const config: NextConfig = {
  reactStrictMode: true,
  // Cache Components (PPR): parte pública da página vira casca estática; o que é de cada pessoa entra por streaming.
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Fontes das imagens de lista (lib/og-list.tsx), lidas do disco: precisam ir junto na função.
  outputFileTracingIncludes: { '/lists/**': ['./assets/fonts/**'] },
  // Acesso ao servidor de dev por outros aparelhos da rede (ex.: celular): DEV_ORIGINS=10.10.40.5
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(',').map((o) => o.trim()).filter(Boolean) ?? [],
  // Imagens baixadas pela API: o navegador pede /media/... ao próprio site.
  // A antiga página "Atividade" virou o Feed.
  async redirects() {
    return [{ source: '/activity', destination: '/feed?tab=following', permanent: true }];
  },
  async rewrites() {
    return [{ source: '/media/:path*', destination: `${apiOrigin}/media/:path*` }];
  },
};

export default config;
