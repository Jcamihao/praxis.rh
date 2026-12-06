-- Ausencia (ferias e ausencias): periodo de um vinculo com tipo e situacao.
-- Datas sao dia civil (DATE), fim e inclusivo. observacao e cifrada pelo app (AAD aadDe('Ausencia', 'observacao', id, escritorioId)).
-- Sem sobreposicao entre periodos nao cancelados do mesmo vinculo: garantida pelo service, sob lock da linha de Vinculo
-- (SELECT ... FOR UPDATE), sem extensao extra (btree_gist). Ver docs/CONTRATO-FERIAS.md.

-- CreateTable
CREATE TABLE "Ausencia" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "inicio" DATE NOT NULL,
    "fim" DATE NOT NULL,
    "situacao" TEXT NOT NULL,
    "observacao" TEXT,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canceladoEm" TIMESTAMP(3),

    CONSTRAINT "Ausencia_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Ausencia_tipo_check" CHECK ("tipo" IN ('FERIAS', 'ATESTADO', 'LICENCA', 'FALTA', 'OUTRO')),
    CONSTRAINT "Ausencia_situacao_check" CHECK ("situacao" IN ('PREVISTA', 'REGISTRADA', 'CANCELADA')),
    CONSTRAINT "Ausencia_periodo_check" CHECK ("fim" >= "inicio"),
    CONSTRAINT "Ausencia_cancelamento_check" CHECK (("situacao" = 'CANCELADA') = ("canceladoEm" IS NOT NULL)),
    CONSTRAINT "Ausencia_prevista_check" CHECK ("situacao" <> 'PREVISTA' OR "tipo" IN ('FERIAS', 'LICENCA'))
);

-- CreateIndex: par (id, escritorioId) e alvo das FKs compostas; vinculo para a checagem de sobreposicao; escritorio para o calendario.
CREATE UNIQUE INDEX "Ausencia_id_escritorioId_key" ON "Ausencia"("id", "escritorioId");
CREATE INDEX "Ausencia_vinculoId_escritorioId_idx" ON "Ausencia"("vinculoId", "escritorioId");
CREATE INDEX "Ausencia_escritorioId_inicio_fim_idx" ON "Ausencia"("escritorioId", "inicio", "fim");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: vinculo e usuario do mesmo escritorio.
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). Le e cria; sem DELETE (ausencia cancela, nao apaga).
-- UPDATE so em inicio, fim, situacao, observacao e canceladoEm: vinculo, tipo, criadoPorId e criadoEm nunca mudam.
REVOKE ALL ON "Ausencia" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Ausencia" TO praxis_rh_app;
GRANT UPDATE ("inicio", "fim", "situacao", "observacao", "canceladoEm") ON "Ausencia" TO praxis_rh_app;

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "Ausencia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Ausencia" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Ausencia" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
