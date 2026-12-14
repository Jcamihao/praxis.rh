-- DP-12: ON DELETE SET NULL sem lista de colunas zera tambem "escritorioId" (NOT NULL, parte da
-- FK composta). Com a lista (Postgres 15+) so "ausenciaOrigemId" vira NULL ao apagar a ausencia.
ALTER TABLE "Afastamento" DROP CONSTRAINT "Afastamento_ausenciaOrigemId_escritorioId_fkey";
ALTER TABLE "Afastamento" ADD CONSTRAINT "Afastamento_ausenciaOrigemId_escritorioId_fkey" FOREIGN KEY ("ausenciaOrigemId", "escritorioId") REFERENCES "Ausencia"("id", "escritorioId") ON DELETE SET NULL ("ausenciaOrigemId") ON UPDATE CASCADE;
