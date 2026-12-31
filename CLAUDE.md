# Savepoint — contexto do projeto

Diário social de jogos, na linha de Letterboxd (filmes) e Skoob (livros). Projeto de **portfólio**, web primeiro.
Toda a interface e os textos são em **português (pt-BR)**.

## Stack e estrutura

Monorepo **Turborepo + pnpm** (pnpm 12: scripts de build liberados via `allowBuilds` em `pnpm-workspace.yaml`).

```
apps/api/        NestJS 11 + Fastify + Prisma (PostgreSQL). REST em /api, porta 3333
apps/web/        Next.js 15 (App Router), porta 3000. CSS puro com tokens, sem framework de UI
packages/shared/ Schemas Zod, enums e tipos — contrato entre web e api (compila para dist/)
```

- **Next como BFF:** o navegador nunca fala com a API. Server Components buscam dados; Server Actions (`apps/web/app/actions.ts`) fazem mutações. JWT em cookie httpOnly `sp_token`.
- Validação com os mesmos schemas Zod nos dois lados (`ZodPipe` na API).
- `/media/*` (capas/banners) é servido pela API e repassado pelo Next via `rewrites` em `next.config.ts`.

## Rodando

```bash
pnpm install
pnpm db:up        # Postgres no Docker (localhost:5433)
pnpm db:migrate
pnpm db:seed      # catálogo + usuários demo + busca de capas (sync)
pnpm dev          # web :3000, api :3333
pnpm test         # testes da API (cria/migra o banco savepoint_test; precisa do pnpm db:up)
```
Login demo: `demo` / `savepoint123` (também `ana`, `bruno`, `carol`, `davi`, `elis`). Não aparece mais na tela de login (removido em 14/12/2026) — só para desenvolvimento/testes.

Env: `apps/api/.env` (DATABASE_URL, JWT_SECRET, IGDB opcional) e `apps/web/.env.local` (API_URL, DEV_ORIGINS). Nenhum dos dois vai para o git.

## O que já foi feito

**Domínio / API**
- Estante (`UserGame`): 7 status (Quero jogar, Jogando, Pausado, Zerado, 100%, Abandonado, Sem fim), nota 1–10 (meia estrela), like, Top 4, plataforma, horas.
- **Jornada do jogador** (`JourneyService`): **Save** = uma jornada com o jogo (Save 1, Save 2… ao rejogar); **checkpoint** (`LogEntry`) = registro do diário dentro do save, sem nota/review, público por padrão (pode ser privado).
  - Nota e review são do save e só com ele fechado (Zerado/100%/Abandonado) ou "Sem fim". A nota oficial fica em `UserGame.rating` (entra na média); ao avaliar um save novo, a pessoa escolhe se substitui.
  - Status da estante reflete o save atual; fechado → Jogando reabre o mesmo save; "Rejogar" (`POST /saves/replay`) abre o próximo. Reviews, curtidas e respostas em `/saves/:id`.
  - Sugestão "sem fim" (`Game.endlessHint`, `catalog/endless-hint.ts`): esportes, MMO, só multijogador (loja da Steam) ou curado sem tempo para zerar. Só destaca "Sem fim" no painel; `pnpm catalog:endless` recalcula.
- Listas (livres ou ranqueadas), follows, feed de atividade, sugestões de quem seguir.
- **Notificações** (`Notification`, `NotificationsService`): curtidas, respostas e novos seguidores, agrupadas na leitura; sino no cabeçalho + `/notificacoes`. Avisos de review apagada não aparecem nem contam.
- **Regras sociais:** limite de frequência no banco (`RateLimit`, `RateLimitService`: curtidas 120, respostas 20, seguir 60 por 10 min → 429); ninguém curte a própria review/checkpoint (400; no site vira só contador); apagar o texto da review apaga curtidas, respostas e avisos dela.
- Estatísticas desnormalizadas em `Game` (`StatsService`).
- Endpoints principais: `/home`, `/games`, `/games/:slug`, `/library/:gameId`, `/logs`, `/lists`, `/users/:username` (+ `/games`, `/diary`, `/reviews`, `/lists`, `/queue`), `/feed`, `/catalog/*`.

**Catálogo e imagens (independente de API de terceiros)**
- Banco local é a fonte da verdade: seed curado (40 jogos) + cadastro pela comunidade + importação em massa.
- **Produção (04/12/2026): 1.548 jogos** — 1.204 importados do IGDB (top 1.500 do ranking) pelo workflow manual **Catálogo** (`.github/workflows/catalog.yml`: `import` / `enrich` / `sync`, roda no GitHub Actions, fora da rede da empresa). Fila do `enrich` vazia: 347 sinopses PT-BR, 833 tempos médios, 669 ids da Steam.
- Capas/banners: **Wikipedia → Wikidata (Steam app id) → CDN da Steam**, sem chave. IGDB é opcional (prioridade quando configurado) — bloqueado na rede da empresa.
- Imagens **baixadas** para `apps/api/storage/media` (fora do git, direitos autorais). Consultas cacheadas em `storage/cache/http` (30 dias). Respeita rate limit da Wikimedia (429/Retry-After).
- `pnpm catalog:sync` (`--force`, `--refresh`, `--limit N`). Jogos sem imagem usam capa procedural (`GameCover`); imagem que falha ao carregar também cai nela (`FallbackImg`).

**Front**
- Tema escuro; fontes: Bricolage Grotesque (títulos), Inter (texto), JetBrains Mono (números), Big Shoulders (capas geradas e números do Top 10). Navbar com cor própria (`--nav-bg`) e linha em degradê.
- Home: boas-vindas, **"Seu save"** (carrossel jogando + quero jogar, com progresso por horas), **Top 10 em alta** (números gigantes vazados estilo Netflix), novidades dos amigos, reviews e listas.
- Página do jogo com banner, painel de ações (status, estrelas, like, Top 4, diário, listas), histograma, estante da comunidade. No celular (≤760px) o painel vira a barra "Você zerou este jogo ⋯" + folha de ações (`ActionSheet`), também aberta pelo ⋯ sobre o banner (`GameTopBar`).
- **Trailer no banner** (`BannerVideo`, só ≥761px): trecho mudo do trailer da Steam por cima da imagem. Os trechos ficam no banco (`BannerClip`, um por jogo, vêm em `GameDetail.bannerClip`); trocar por SQL, sem deploy (ver `DEPLOY.md`).
- Compartilhar: prévia de link (`/games/:slug/og`, `/u/:u/reviews/:id/og`) usa o banner recortado em JPEG 1200×630 via `sharp` (cartão gerado se não houver banner); Stories em `/games/:slug/story` e `/u/:u/reviews/:id/story`.
- **Listas estilo "coleção"** (`lib/og-list.tsx`): grade de capas com nome e etiqueta no canto (**#posição** se ranqueada, **ano** se livre); última vaga vira "+N jogos" quando passa do limite. Três formatos em JPEG, `private, no-store`: prévia do link (`opengraph-image.tsx`, 1200×630), horizontal `/lists/:id/image` (1920×1080) e Stories `/lists/:id/story` (1080×1920). O botão Compartilhar da lista abre menu com link + as duas imagens (`ShareButton` com `images[]`).
- Imagens de lista usam as fontes do site (Bricolage Grotesque, Big Shoulders — OFL, em `apps/web/assets/fonts`, incluídas na função via `outputFileTracingIncludes`). Cuidado no gerador (Satori): fragmento `<>` como filho pode sumir com o 2º elemento — usar `<div>`.
- Steam: quem não conectou vê o logo da Steam ao lado do "+" no cabeçalho (`SteamHeaderLink`, dica só no hover); o antigo cartão grande da home foi removido.
- Perfil com HUD de contadores, Top 4, carrosséis, diário por mês, abas.
- Capa da página do jogo é uma **carta 3D** (`CoverCard`, Motion): voa para o centro (`layoutId`), inclina com o mouse e vira para mostrar o verso com a ficha do jogo.
- Componentes-chave: `Slider` (carrossel com scroll-snap, tamanhos `md`/`lg`/`rank`), `QueueCarousel`, `TopRanking`, `UserMenu` (fecha ao clicar fora/Esc/navegar), `ShareButton` (link, imagem de Stories ou várias imagens), `Avatar` (silhueta, sem iniciais).
- Responsivo verificado em 360/390px (sem overflow horizontal) e desktop.

## Convenções e decisões a manter

- **Verificar visualmente** mudanças de layout com screenshot (desktop e celular) antes de considerar pronto. Chromium headless do Playwright funciona com libs extraídas localmente (sem sudo) e é controlado via CDP.
- Grades com `minmax(0, 1fr)`; imagens de capa em posição absoluta dentro da moldura 3:4 (tamanho real nunca afeta o layout).
- Legenda/tooltip das capas só em dispositivos com mouse (`hover: hover`); no toque, nada fica "grudado".
- Mudanças visuais pedidas pelo usuário: aplicar **só** o que foi pedido; ele prefere ajustes pontuais a redesigns.
- Não rodar `next build` com o `pnpm dev` ativo (os dois usam `.next`).
- Commits com mensagem em português/inglês convencional (`feat:`, `fix:`).

## Produção

- API roda como servidor (`src/main.ts`) **ou** como função serverless (`src/serverless.ts` ← `api/index.js`), ambos via `src/app.factory.ts`.
- Imagens: `MediaService` usa disco local ou **Vercel Blob** (quando há `BLOB_READ_WRITE_TOKEN`). O sync envia para o Blob as imagens já baixadas em `storage/media`.
- **Vercel Blob (Hobby): 2.000 operações avançadas (put/list) por ciclo** — o ciclo **não** vira no dia 1º. Jogo novo importado ≈ 2 ops; `sync` ≈ 4. **Store `savepoint-media` suspenso desde 04/12/2026** (2,2K/2K): todas as capas/banners em produção apontam para URLs externas (IGDB / CDN da Steam); as URLs antigas do Blob estão em `apps/api/storage/backups/blob-urls-2026-12-04.json` (local). Consumo e data de reset só no painel da Vercel (Usage); o CLI mostra só o status (`vercel blob list-stores`).
- Erros conhecidos do Prisma viram 400/404/409 (`PrismaExceptionFilter`). Datas no futuro são rejeitadas.
- Respostas em reviews (`ReviewComment`) e marcas do usuário no catálogo (`GET /library/marks`).

## O que falta / próximos passos

- [ ] Conferir visualmente o último ajuste do Top 10 (alinhamento do "1" com a margem — `.slider--rank` com `--rank-shift`).
- [x] CI no GitHub Actions (`.github/workflows/ci.yml`): typecheck, build e `pnpm audit` (só alerta) em push na `main` e em PRs.
- [x] Testes da API (Vitest, integração contra Postgres real): jornada/saves, login com limite e listas — `pnpm test`; banco `savepoint_test` (local no Docker, CI com serviço postgres). Arquivos `src/**/*.test.ts`, helpers em `apps/api/test/`.
- [x] Testes no navegador (Playwright, `apps/web/e2e/`): login pela tela, home, jogo, editor de lista (cria/reordena/exclui) e folha de ações no celular — `pnpm --filter @savepoint/web e2e` (reaproveita o `pnpm dev`; local precisa de `LD_LIBRARY_PATH`/`FONTCONFIG_FILE` do Chromium, ver memória). No CI, job próprio com seed e web em modo dev (BotID bloqueia login em `next start` fora da Vercel).
- [x] Limite de tentativas de login (8 erros/15 min por conta, guardado no banco — `LoginThrottle`).
- [ ] Upload de foto de perfil (hoje todos usam a silhueta).
- [ ] **Blob suspenso:** ver no painel quando o ciclo vira; então restaurar as URLs do Blob pelo backup (não gasta operações) ou manter as externas. Decidir armazenamento a longo prazo (esperar/Hobby, Pro ou Cloudflare R2). Nada grava no Blob até lá (import, sync, Steam dos usuários).
- [ ] Imagens faltando: *Final Fantasy VII Remake* e *Horizon Chase Turbo* (download bloqueado/limitado na rede da empresa — rodar `pnpm catalog:sync` fora dela); *Minecraft* não tem capa na Wikipedia. Exclusivos de console não têm banner (vem da Steam).
- [x] Importar biblioteca e horas da Steam: Configurações → Steam (OpenID + `STEAM_API_KEY`), importação automática em lotes ao conectar (`SteamModule`). Também `pnpm catalog:import` (IGDB em massa).
- [ ] "O que jogo agora?" — sugestão do backlog pelo tempo disponível.
- [x] Notificações (PR #59) e regras sociais (PR #60).
- [ ] Retrospectiva anual compartilhável; respostas avisando todos os participantes; bloquear/denunciar. Plano completo em `docs/ROADMAP.md` (local, fora do git).
- [x] **Deploy na Vercel** (ver `DEPLOY.md`): `savepoint-api` (https://savepoint-api.vercel.app/api) e `savepoint-web` (https://savepoint-hub.vercel.app), Neon (Postgres) + Vercel Blob, deploy automático a cada push na `main`.
- [ ] Acesso pelo celular físico: exige `portproxy` + regra de firewall no Windows (WSL2) — ver histórico/README; rede da empresa pode bloquear.
