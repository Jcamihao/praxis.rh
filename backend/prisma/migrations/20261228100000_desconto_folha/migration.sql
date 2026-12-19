-- Descontos em folha por competencia (UNIFORME, PLANO_SAUDE, OUTROS). So APROVADO entra no calculo.
-- Papel app le, insere e atualiza apenas situacao e aprovacao (GRANT por coluna). Sem DELETE.

CREATE TABLE "DescontoFolha" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "competenciaId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "descricao" TEXT,
    "autorizacaoEm" DATE NOT NULL,
    "autorizacaoRef" TEXT NOT NULL,
    "situacao" TEXT NOT NULL DEFAULT 'PROPOSTO',
    "propostoPorId" TEXT NOT NULL,
    "aprovadoPorId" TEXT,
    "aprovadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DescontoFolha_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DescontoFolha_tipo_check" CHECK ("tipo" IN ('UNIFORME', 'PLANO_SAUDE', 'OUTROS')),
    CONSTRAINT "DescontoFolha_valor_check" CHECK ("valorCentavos" >= 1 AND "valorCentavos" <= 2147483647),
    CONSTRAINT "DescontoFolha_situacao_check" CHECK ("situacao" IN ('PROPOSTO', 'APROVADO', 'CANCELADO')),
    CONSTRAINT "DescontoFolha_descricao_check" CHECK ("tipo" <> 'OUTROS' OR "descricao" IS NOT NULL),
    CONSTRAINT "DescontoFolha_aprovacao_check" CHECK ("situacao" <> 'APROVADO' OR ("aprovadoPorId" IS NOT NULL AND "aprovadoEm" IS NOT NULL))
);

CREATE INDEX "DescontoFolha_competenciaId_vinculoId_idx" ON "DescontoFolha"("competenciaId", "vinculoId");
CREATE INDEX "DescontoFolha_vinculoId_escritorioId_empresaClienteId_idx" ON "DescontoFolha"("vinculoId", "escritorioId", "empresaClienteId");

ALTER TABLE "DescontoFolha" ADD CONSTRAINT "DescontoFolha_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DescontoFolha" ADD CONSTRAINT "DescontoFolha_competenciaId_escritorioId_empresa_fkey" FOREIGN KEY ("competenciaId", "escritorioId", "empresaClienteId") REFERENCES "CompetenciaFolha"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DescontoFolha" ADD CONSTRAINT "DescontoFolha_vinculoId_escritorioId_empresaCli_fkey" FOREIGN KEY ("vinculoId", "escritorioId", "empresaClienteId") REFERENCES "Vinculo"("id", "escritorioId", "empresaClienteId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DescontoFolha" ADD CONSTRAINT "DescontoFolha_propostoPorId_escritorioId_fkey" FOREIGN KEY ("propostoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DescontoFolha" ADD CONSTRAINT "DescontoFolha_aprovadoPorId_escritorioId_fkey" FOREIGN KEY ("aprovadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "DescontoFolha" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "DescontoFolha" TO praxis_rh_app;
GRANT UPDATE ("situacao", "aprovadoPorId", "aprovadoEm") ON "DescontoFolha" TO praxis_rh_app;

ALTER TABLE "DescontoFolha" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DescontoFolha" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "DescontoFolha" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
