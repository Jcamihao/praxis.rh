-- Fontes de dado da folha (decisao do dono, 2026-12-09): abono de ferias e especie do afastamento.
-- abonoDias so vale para FERIAS (0 a 10 dias); especie so vale para LICENCA. Nulos = pendencia na folha.

-- AlterTable
ALTER TABLE "Ausencia" ADD COLUMN "abonoDias" SMALLINT;
ALTER TABLE "Ausencia" ADD COLUMN "especie" TEXT;

-- CreateCheck
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_abonoDias_check"
  CHECK ("abonoDias" IS NULL OR ("tipo" = 'FERIAS' AND "abonoDias" BETWEEN 0 AND 10));
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_especie_check"
  CHECK ("especie" IS NULL OR ("tipo" = 'LICENCA' AND "especie" IN ('AUXILIO_DOENCA', 'ACIDENTE_TRABALHO', 'MATERNIDADE', 'OUTRA')));

-- Privilegios do runtime (praxis_rh_app): INSERT ja cobre as colunas novas (grant de tabela); UPDATE e por coluna.
GRANT UPDATE ("abonoDias", "especie") ON "Ausencia" TO praxis_rh_app;
