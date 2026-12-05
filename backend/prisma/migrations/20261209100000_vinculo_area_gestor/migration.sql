-- Painel de pessoas: area (texto livre, opcional) e gestor (outro vinculo da mesma empresa-cliente).
-- Gestor e FK composta com escritorioId, como as demais filhas. O app garante que o gestor e da mesma empresa
-- e que nao ha ciclo de dois niveis (422); o banco garante que nao aponta para o proprio vinculo.

ALTER TABLE "Vinculo" ADD COLUMN "area" TEXT;
ALTER TABLE "Vinculo" ADD COLUMN "gestorVinculoId" TEXT;

ALTER TABLE "Vinculo" ADD CONSTRAINT "Vinculo_area_tamanho_check" CHECK ("area" IS NULL OR char_length("area") BETWEEN 1 AND 60);
ALTER TABLE "Vinculo" ADD CONSTRAINT "Vinculo_gestor_nao_proprio_check" CHECK ("gestorVinculoId" IS NULL OR "gestorVinculoId" <> "id");

-- AddForeignKey: gestor do mesmo escritorio (MATCH SIMPLE: sem gestor nao confere).
ALTER TABLE "Vinculo" ADD CONSTRAINT "Vinculo_gestorVinculoId_escritorioId_fkey" FOREIGN KEY ("gestorVinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "Vinculo_escritorioId_gestorVinculoId_idx" ON "Vinculo"("escritorioId", "gestorVinculoId");

-- Privilegios do runtime: area e gestor entram no UPDATE (o grant de cargo e dataDesligamento segue igual).
GRANT UPDATE ("area", "gestorVinculoId") ON "Vinculo" TO praxis_rh_app;
