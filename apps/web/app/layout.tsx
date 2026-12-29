import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import type { Metadata } from 'next';
import { Big_Shoulders, Bricolage_Grotesque, Inter, JetBrains_Mono } from 'next/font/google';
import { Suspense } from 'react';
import { NavHistory } from '@/components/NavHistory';
import { NavProgress } from '@/components/NavProgress';
import { SiteFooter, SiteHeader } from '@/components/SiteHeader';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site';
import './globals.css';

// Títulos: Bricolage Grotesque (tamanho óptico: mais expressiva quanto maior o texto).
// Para voltar à anterior: Space_Grotesk({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-display-src' })
const display = Bricolage_Grotesque({ subsets: ['latin'], axes: ['opsz'], variable: '--font-display-src' });
// Capas geradas: Big Shoulders, condensada, com cara de caixa de jogo.
const cover = Big_Shoulders({ subsets: ['latin'], axes: ['opsz'], variable: '--font-cover-src' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jet = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500', '700'], variable: '--font-jet' });

export const metadata: Metadata = {
  // Base para URLs absolutas de canonical, og:image e sitemap (ver lib/site.ts: SITE_URL).
  metadataBase: new URL(SITE_URL),
  title: { default: 'Savepoint — seu diário de jogos', template: '%s · Savepoint' },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // Sem canonical/og:url aqui: o Next herda o layout em toda página que não define os seus,
  // e todas passariam a apontar para a home. Cada página pública define os próprios.
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'pt_BR',
    title: 'Savepoint — seu diário de jogos',
    description: SITE_DESCRIPTION,
  },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${display.variable} ${cover.variable} ${inter.variable} ${jet.variable}`}>
      <body>
        <a href="#conteudo" className="skip-link">
          Pular para o conteúdo
        </a>
        {/* useSearchParams exige Suspense; sem fallback (a barra só aparece ao navegar). */}
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        {/* Lê o caminho da URL: no PPR, partes assim ficam fora da casca estática. */}
        <Suspense fallback={null}>
          <NavHistory />
        </Suspense>
        <SiteHeader />
        <main id="conteudo" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
        {/* Web Vitals de quem usa o site de verdade (painel da Vercel → Speed Insights). Lê a rota: fica no Suspense. */}
        <Suspense fallback={null}>
          <SpeedInsights />
        </Suspense>
        {/* Visitas e páginas mais vistas (painel da Vercel → Analytics). Lê a rota: fica no Suspense. */}
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
