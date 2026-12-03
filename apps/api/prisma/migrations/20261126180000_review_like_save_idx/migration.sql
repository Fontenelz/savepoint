-- Contar curtidas por review (ReviewLike por saveId): a PK (userId, saveId) não serve para isso.
CREATE INDEX "ReviewLike_saveId_idx" ON "ReviewLike"("saveId");
