-- Mestre de folha (cadastro do vinculo para o calculo), salarios por vigencia e dependentes.
-- Ver models no schema.prisma. Cifras no service (AAD canônico); o banco so ve 'v1.*'.

-- CreateTable
CREATE TABLE "MestreFolha" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "cbo" TEXT NOT NULL,
    "sindicato" TEXT,
    "minutosMensais" INTEGER NOT NULL DEFAULT 13200,
    "adicionalHe50Bps" INTEGER NOT NULL DEFAULT 5000,
    "adicionalHe100Bps" INTEGER NOT NULL DEFAULT 10000,
    "adicionalNoturnoBps" INTEGER NOT NULL DEFAULT 2000,
    "horaNoturnaMinutos" INTEGER NOT NULL DEFAULT 53,
    "noturnoDas" TEXT NOT NULL DEFAULT '22:00',
    "noturnoAte" TEXT NOT NULL DEFAULT '05:00',
    "limiteHeMensalMinutos" INTEGER,
    "insalubridadeBps" INTEGER,
    "periculosidadeBps" INTEGER,
    "pencao" TEXT,
    "dadosBancarios" TEXT,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MestreFolha_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalarioVigencia" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "mestreId" TEXT NOT NULL,
    "desde" DATE NOT NULL,
    "ate" DATE,
    "valorCifrado" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalarioVigencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DependenteFolha" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "mestreId" TEXT NOT NULL,
    "nomeCifrado" TEXT NOT NULL,
    "cpfCifrado" TEXT NOT NULL,
    "paraIrrf" BOOLEAN NOT NULL DEFAULT true,
    "paraSalarioFamilia" BOOLEAN NOT NULL DEFAULT false,
    "desde" DATE NOT NULL,
    "ate" DATE,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DependenteFolha_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MestreFolha_id_escritorioId_key" ON "MestreFolha"("id", "escritorioId");

-- CreateIndex
CREATE UNIQUE INDEX "MestreFolha_vinculoId_escritorioId_key" ON "MestreFolha"("vinculoId", "escritorioId");

-- CreateIndex
CREATE INDEX "MestreFolha_escritorioId_idx" ON "MestreFolha"("escritorioId");

-- CreateIndex
CREATE UNIQUE INDEX "SalarioVigencia_id_escritorioId_key" ON "SalarioVigencia"("id", "escritorioId");

-- CreateIndex
CREATE UNIQUE INDEX "SalarioVigencia_mestreId_desde_key" ON "SalarioVigencia"("mestreId", "desde");

-- CreateIndex
CREATE INDEX "SalarioVigencia_escritorioId_mestreId_idx" ON "SalarioVigencia"("escritorioId", "mestreId");

-- CreateIndex
CREATE UNIQUE INDEX "DependenteFolha_id_escritorioId_key" ON "DependenteFolha"("id", "escritorioId");

-- CreateIndex
CREATE INDEX "DependenteFolha_escritorioId_mestreId_idx" ON "DependenteFolha"("escritorioId", "mestreId");

-- AddForeignKey
ALTER TABLE "MestreFolha" ADD CONSTRAINT "MestreFolha_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: um mestre por vinculo, mesmo escritorio.
ALTER TABLE "MestreFolha" ADD CONSTRAINT "MestreFolha_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: quem criou o mestre.
ALTER TABLE "MestreFolha" ADD CONSTRAINT "MestreFolha_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalarioVigencia" ADD CONSTRAINT "SalarioVigencia_mestreId_escritorioId_fkey" FOREIGN KEY ("mestreId", "escritorioId") REFERENCES "MestreFolha"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DependenteFolha" ADD CONSTRAINT "DependenteFolha_mestreId_escritorioId_fkey" FOREIGN KEY ("mestreId", "escritorioId") REFERENCES "MestreFolha"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). Chaves e criador nunca mudam; UPDATE só nas
-- colunas editaveis. DELETE nao existe: vigencia se fecha com `ate`, dependente se desativa com `ate`.
REVOKE ALL ON "MestreFolha" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "MestreFolha" TO praxis_rh_app;
GRANT UPDATE ("cbo", "sindicato", "minutosMensais", "adicionalHe50Bps", "adicionalHe100Bps", "adicionalNoturnoBps", "horaNoturnaMinutos", "noturnoDas", "noturnoAte", "limiteHeMensalMinutos", "insalubridadeBps", "periculosidadeBps", "pencao", "dadosBancarios", "atualizadoEm") ON "MestreFolha" TO praxis_rh_app;

REVOKE ALL ON "SalarioVigencia" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "SalarioVigencia" TO praxis_rh_app;
GRANT UPDATE ("ate", "valorCifrado") ON "SalarioVigencia" TO praxis_rh_app;

REVOKE ALL ON "DependenteFolha" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "DependenteFolha" TO praxis_rh_app;
GRANT UPDATE ("nomeCifrado", "cpfCifrado", "paraIrrf", "paraSalarioFamilia", "desde", "ate") ON "DependenteFolha" TO praxis_rh_app;

-- RLS ENABLE + FORCE + tenant_isolation (padrao do repo).
ALTER TABLE "MestreFolha" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MestreFolha" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "MestreFolha" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "SalarioVigencia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SalarioVigencia" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "SalarioVigencia" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "DependenteFolha" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DependenteFolha" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "DependenteFolha" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
