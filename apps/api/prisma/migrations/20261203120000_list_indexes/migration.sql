-- Listas de uma pessoa (perfil e contagem): não havia índice por userId.
CREATE INDEX "GameList_userId_idx" ON "GameList"("userId");

-- Listas que contêm um jogo (página do jogo): o unique (listId, gameId) não serve para buscar por gameId.
CREATE INDEX "ListItem_gameId_idx" ON "ListItem"("gameId");
