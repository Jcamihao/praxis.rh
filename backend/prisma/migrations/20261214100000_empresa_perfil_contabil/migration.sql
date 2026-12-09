-- Perfil contabil da empresa (item 17 dos conectores). Colunas nullable: empresa sem perfil segue valida.
-- A faixa tambem vive em CHECK, para o banco recusar valor fora do contrato mesmo sem a API.

ALTER TABLE "EmpresaCliente"
  ADD COLUMN "regimeTributario" TEXT,
  ADD COLUMN "grauRisco" SMALLINT,
  ADD COLUMN "fap" NUMERIC(5,4),
  ADD COLUMN "convencaoPadraoId" TEXT;

ALTER TABLE "EmpresaCliente" ADD CONSTRAINT "EmpresaCliente_regimeTributario_check" CHECK ("regimeTributario" IN ('SIMPLES', 'OUTRO'));
ALTER TABLE "EmpresaCliente" ADD CONSTRAINT "EmpresaCliente_grauRisco_check" CHECK ("grauRisco" BETWEEN 1 AND 3);
ALTER TABLE "EmpresaCliente" ADD CONSTRAINT "EmpresaCliente_fap_check" CHECK ("fap" BETWEEN 0.5000 AND 2.0000);

-- Convencao padrao precisa ser da MESMA empresa e do MESMO escritorio (par composto ja existe em ConvencaoFolha).
ALTER TABLE "EmpresaCliente" ADD CONSTRAINT "EmpresaCliente_convencaoPadraoId_escritorioId_fkey" FOREIGN KEY ("convencaoPadraoId", "escritorioId") REFERENCES "ConvencaoFolha"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegio do runtime: UPDATE so nestas 4 colunas. O resto da empresa segue sem UPDATE.
GRANT UPDATE ("regimeTributario", "grauRisco", "fap", "convencaoPadraoId") ON "EmpresaCliente" TO praxis_rh_app;
