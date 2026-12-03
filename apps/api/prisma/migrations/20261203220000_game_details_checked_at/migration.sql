-- Fila do catalog:enrich: jogos ainda não completados (sinopse, Steam, tempo médio).
ALTER TABLE "Game" ADD COLUMN "detailsCheckedAt" TIMESTAMP(3);

-- Jogos que já existem passaram pelo enrich na importação (ou são curados): saem da fila.
UPDATE "Game" SET "detailsCheckedAt" = CURRENT_TIMESTAMP;
