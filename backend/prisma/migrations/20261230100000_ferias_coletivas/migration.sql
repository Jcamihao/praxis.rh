-- Ferias coletivas (F2): campanha por empresa cliente. Tabela nova: so CREATE, sem UPDATE/DELETE de dado existente.
-- Papel app le, insere e atualiza so situacao, avisos e datas de aplicacao/cancelamento (GRANT por coluna). Sem DELETE.
-- Ausencia ganha origem COLETIVA e feriasColetivasId (linhas atuais ficam DIRETA/PEDIDO com feriasColetivasId nulo).

CREATE TABLE "FeriasColetivas" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "empresaClienteId" TEXT NOT NULL,
    "inicio" DATE NOT NULL,
    "fim" DATE NOT NULL,
    "situacao" TEXT NOT NULL DEFAULT 'PLANEJADA',
    "avisoMinisterioEm" DATE,
    "avisoSindicatoEm" DATE,
    "avisoLocalEm" DATE,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aplicadoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),

    CONSTRAINT "FeriasColetivas_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeriasColetivas_periodo_check" CHECK ("fim" >= "inicio"),
    CONSTRAINT "FeriasColetivas_minimo_dias_check" CHECK ("fim" - "inicio" + 1 >= 10),
    CONSTRAINT "FeriasColetivas_situacao_check" CHECK ("situacao" IN ('PLANEJADA', 'APLICADA', 'CANCELADA')),
    CONSTRAINT "FeriasColetivas_aplicada_check" CHECK ("situacao" <> 'APLICADA' OR "aplicadoEm" IS NOT NULL),
    CONSTRAINT "FeriasColetivas_cancelada_check" CHECK ("situacao" <> 'CANCELADA' OR "canceladoEm" IS NOT NULL)
);

CREATE UNIQUE INDEX "FeriasColetivas_id_escritorioId_key" ON "FeriasColetivas"("id", "escritorioId");
CREATE INDEX "FeriasColetivas_escritorioId_empresaClienteId_inicio_idx" ON "FeriasColetivas"("escritorioId", "empresaClienteId", "inicio");

ALTER TABLE "FeriasColetivas" ADD CONSTRAINT "FeriasColetivas_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FeriasColetivas" ADD CONSTRAINT "FeriasColetivas_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FeriasColetivas" ADD CONSTRAINT "FeriasColetivas_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Ausencia: origem COLETIVA e o vinculo com a campanha. Recria o CHECK de origem mantendo DIRETA e PEDIDO.
-- Coluna nova sem DEFAULT: nula nas linhas atuais, que passam no CHECK novo (origem nao e COLETIVA).
ALTER TABLE "Ausencia" ADD COLUMN "feriasColetivasId" TEXT;
ALTER TABLE "Ausencia" DROP CONSTRAINT "Ausencia_origem_check";
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_origem_check" CHECK ("origem" IN ('DIRETA', 'PEDIDO', 'COLETIVA'));
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_feriasColetivas_check" CHECK (("feriasColetivasId" IS NOT NULL) = ("origem" = 'COLETIVA'));
CREATE INDEX "Ausencia_feriasColetivasId_idx" ON "Ausencia"("feriasColetivasId");
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_feriasColetivasId_escritorioId_fkey" FOREIGN KEY ("feriasColetivasId", "escritorioId") REFERENCES "FeriasColetivas"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). A coluna nova de Ausencia cai no SELECT, INSERT de tabela
-- ja concedido; nao ha UPDATE nela (ausencia coletiva nao muda o vinculo com a campanha pelo app).
REVOKE ALL ON "FeriasColetivas" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "FeriasColetivas" TO praxis_rh_app;
GRANT UPDATE ("situacao", "avisoMinisterioEm", "avisoSindicatoEm", "avisoLocalEm", "aplicadoEm", "canceladoEm") ON "FeriasColetivas" TO praxis_rh_app;

ALTER TABLE "FeriasColetivas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FeriasColetivas" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "FeriasColetivas" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
