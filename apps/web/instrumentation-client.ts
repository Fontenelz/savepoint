import { initBotId } from 'botid/client/core';

// Vercel BotID: anexa o desafio invisível às requisições listadas. Server Actions são POST para a
// página onde o formulário está; o servidor confere com checkBotId() (app/actions.ts).
initBotId({
  protect: [
    { path: '/login', method: 'POST' },
    { path: '/register', method: 'POST' },
    { path: '/games/new', method: 'POST' },
  ],
});
