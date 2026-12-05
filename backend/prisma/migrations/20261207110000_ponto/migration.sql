-- Ponto e banco de horas (backend): registro interno e manual de jornada. NAO e REP (Portaria 671/2021).
-- Ver docs/CONTRATO-PONTO.md. Horarios sao minutos desde 00:00 (inteiros). observacao e motivo sao cifrados pelo app.
-- Sem linha em JornadaVinculo = jornada padrao (09:00, 480 min, segunda a sexta).

-- CreateTable: jornada do vinculo
CREATE TABLE "JornadaVinculo" (
    "vinculoId" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "entradaPrevistaMin" SMALLINT NOT NULL DEFAULT 540,
    "jornadaDiariaMin" SMALLINT NOT NULL DEFAULT 480,
    "diasUteis" SMALLINT NOT NULL DEFAULT 62,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JornadaVinculo_pkey" PRIMARY KEY ("vinculoId", "escritorioId"),
    CONSTRAINT "JornadaVinculo_entrada_check" CHECK ("entradaPrevistaMin" BETWEEN 0 AND 1439),
    CONSTRAINT "JornadaVinculo_jornada_check" CHECK ("jornadaDiariaMin" BETWEEN 60 AND 720),
    CONSTRAINT "JornadaVinculo_dias_check" CHECK ("diasUteis" BETWEEN 1 AND 127)
);

-- CreateTable: marcacao de um dia do vinculo (saida nula = dia em aberto)
CREATE TABLE "MarcacaoPonto" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "entrada" SMALLINT NOT NULL,
    "saidaIntervalo" SMALLINT,
    "retornoIntervalo" SMALLINT,
    "saida" SMALLINT,
    "observacao" TEXT,
    "origem" TEXT NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarcacaoPonto_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MarcacaoPonto_entrada_check" CHECK ("entrada" BETWEEN 0 AND 1439),
    CONSTRAINT "MarcacaoPonto_saidaIntervalo_check" CHECK ("saidaIntervalo" IS NULL OR "saidaIntervalo" BETWEEN 0 AND 1439),
    CONSTRAINT "MarcacaoPonto_retornoIntervalo_check" CHECK ("retornoIntervalo" IS NULL OR "retornoIntervalo" BETWEEN 0 AND 1439),
    CONSTRAINT "MarcacaoPonto_saida_check" CHECK ("saida" IS NULL OR "saida" BETWEEN 0 AND 1439),
    CONSTRAINT "MarcacaoPonto_intervalo_check" CHECK (("saidaIntervalo" IS NULL) = ("retornoIntervalo" IS NULL)),
    CONSTRAINT "MarcacaoPonto_ordem_check" CHECK (
        ("saidaIntervalo" IS NULL OR "retornoIntervalo" IS NULL OR ("entrada" < "saidaIntervalo" AND "saidaIntervalo" < "retornoIntervalo"))
        AND ("saida" IS NULL OR ("entrada" < "saida" AND ("retornoIntervalo" IS NULL OR "retornoIntervalo" < "saida")))
    ),
    CONSTRAINT "MarcacaoPonto_origem_check" CHECK ("origem" IN ('MANUAL', 'AJUSTADA'))
);

-- CreateTable: ajuste de banco de horas (so insere e apaga; corrige-se apagando e lancando de novo)
CREATE TABLE "AjusteBancoHoras" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "minutos" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AjusteBancoHoras_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AjusteBancoHoras_minutos_check" CHECK ("minutos" BETWEEN -720 AND 720 AND "minutos" <> 0)
);

-- CreateTable: feriado ou ponte do escritorio
CREATE TABLE "DiaNaoUtil" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "DiaNaoUtil_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DiaNaoUtil_nome_check" CHECK (char_length("nome") BETWEEN 1 AND 80)
);

-- CreateTable: "lembrado" de uma pendencia de ponto (registro, nao envia nada)
CREATE TABLE "LembretePonto" (
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "lembradoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lembradoPorId" TEXT NOT NULL,

    CONSTRAINT "LembretePonto_pkey" PRIMARY KEY ("escritorioId", "vinculoId", "dia")
);

-- Indices e FKs. Par (id, escritorioId) e alvo das FKs compostas; FK sempre amarra o escritorio.
CREATE UNIQUE INDEX "MarcacaoPonto_id_escritorioId_key" ON "MarcacaoPonto"("id", "escritorioId");
CREATE UNIQUE INDEX "MarcacaoPonto_escritorioId_vinculoId_dia_key" ON "MarcacaoPonto"("escritorioId", "vinculoId", "dia");
CREATE INDEX "MarcacaoPonto_escritorioId_dia_idx" ON "MarcacaoPonto"("escritorioId", "dia");
CREATE UNIQUE INDEX "AjusteBancoHoras_id_escritorioId_key" ON "AjusteBancoHoras"("id", "escritorioId");
CREATE INDEX "AjusteBancoHoras_escritorioId_vinculoId_idx" ON "AjusteBancoHoras"("escritorioId", "vinculoId");
CREATE UNIQUE INDEX "DiaNaoUtil_escritorioId_dia_key" ON "DiaNaoUtil"("escritorioId", "dia");
CREATE INDEX "LembretePonto_escritorioId_dia_idx" ON "LembretePonto"("escritorioId", "dia");

ALTER TABLE "JornadaVinculo" ADD CONSTRAINT "JornadaVinculo_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "JornadaVinculo" ADD CONSTRAINT "JornadaVinculo_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MarcacaoPonto" ADD CONSTRAINT "MarcacaoPonto_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MarcacaoPonto" ADD CONSTRAINT "MarcacaoPonto_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MarcacaoPonto" ADD CONSTRAINT "MarcacaoPonto_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AjusteBancoHoras" ADD CONSTRAINT "AjusteBancoHoras_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AjusteBancoHoras" ADD CONSTRAINT "AjusteBancoHoras_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AjusteBancoHoras" ADD CONSTRAINT "AjusteBancoHoras_criadoPorId_escritorioId_fkey" FOREIGN KEY ("criadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DiaNaoUtil" ADD CONSTRAINT "DiaNaoUtil_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LembretePonto" ADD CONSTRAINT "LembretePonto_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LembretePonto" ADD CONSTRAINT "LembretePonto_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LembretePonto" ADD CONSTRAINT "LembretePonto_lembradoPorId_escritorioId_fkey" FOREIGN KEY ("lembradoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). REVOKE ALL antes do GRANT zera qualquer heranca.
-- Sem DELETE em jornada e lembrete; ajuste e feriado so entram e saem (sem UPDATE).
REVOKE ALL ON "JornadaVinculo" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "JornadaVinculo" TO praxis_rh_app;
GRANT UPDATE ("entradaPrevistaMin", "jornadaDiariaMin", "diasUteis", "atualizadoEm") ON "JornadaVinculo" TO praxis_rh_app;

REVOKE ALL ON "MarcacaoPonto" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "MarcacaoPonto" TO praxis_rh_app;
GRANT UPDATE ("entrada", "saidaIntervalo", "retornoIntervalo", "saida", "observacao", "origem", "atualizadoEm") ON "MarcacaoPonto" TO praxis_rh_app;

REVOKE ALL ON "AjusteBancoHoras" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "AjusteBancoHoras" TO praxis_rh_app;

REVOKE ALL ON "DiaNaoUtil" FROM praxis_rh_app;
GRANT SELECT, INSERT, DELETE ON "DiaNaoUtil" TO praxis_rh_app;

REVOKE ALL ON "LembretePonto" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "LembretePonto" TO praxis_rh_app;

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "JornadaVinculo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JornadaVinculo" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "JornadaVinculo" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "MarcacaoPonto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MarcacaoPonto" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "MarcacaoPonto" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "AjusteBancoHoras" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AjusteBancoHoras" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "AjusteBancoHoras" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "DiaNaoUtil" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DiaNaoUtil" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "DiaNaoUtil" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "LembretePonto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LembretePonto" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "LembretePonto" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
