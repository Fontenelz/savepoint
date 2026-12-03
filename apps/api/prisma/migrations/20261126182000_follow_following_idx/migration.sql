-- Contar seguidores (perfil): a PK (followerId, followingId) não serve para buscar por followingId.
CREATE INDEX "Follow_followingId_idx" ON "Follow"("followingId");
