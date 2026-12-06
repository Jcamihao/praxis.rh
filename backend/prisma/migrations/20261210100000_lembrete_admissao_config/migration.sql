-- Lembretes de admissao (configuracao e historico). So guarda regra e historico: nao ha envio real ainda.
-- ConfigLembreteAdmissao: uma linha por escritorio. LembreteAdmissaoEnviado: historico, sem rota de escrita.
-- O nome da pessoa nao e guardado aqui: sai da admissao (Pessoa.nome ja e cifrado).

-- CreateTable
CREATE TABLE "ConfigLembreteAdmissao" (
    "escritorioId" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL,
    "canal" TEXT NOT NULL,
    "dias" INTEGER[],
    "repetirACadaDias" INTEGER NOT NULL,
    "hora" TEXT NOT NULL,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConfigLembreteAdmissao_pkey" PRIMARY KEY ("escritorioId"),
    CONSTRAINT "ConfigLembreteAdmissao_canal_check" CHECK ("canal" IN ('EMAIL', 'WHATSAPP')),
    CONSTRAINT "ConfigLembreteAdmissao_dias_check" CHECK (cardinality("dias") BETWEEN 1 AND 8 AND 1 <= ALL ("dias") AND 30 >= ALL ("dias")),
    CONSTRAINT "ConfigLembreteAdmissao_repetir_check" CHECK ("repetirACadaDias" BETWEEN 1 AND 30),
    CONSTRAINT "ConfigLembreteAdmissao_hora_check" CHECK ("hora" ~ '^(0[89]|1[0-8]):00$')
);

CREATE TABLE "LembreteAdmissaoEnviado" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "admissaoId" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "canal" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "motivo" TEXT,
    "enviadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LembreteAdmissaoEnviado_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LembreteAdmissaoEnviado_canal_check" CHECK ("canal" IN ('EMAIL', 'WHATSAPP', 'SMS')),
    CONSTRAINT "LembreteAdmissaoEnviado_resultado_check" CHECK ("resultado" IN ('ENVIADO', 'FALHOU', 'PULADO')),
    CONSTRAINT "LembreteAdmissaoEnviado_descricao_check" CHECK (char_length("descricao") BETWEEN 1 AND 200),
    CONSTRAINT "LembreteAdmissaoEnviado_motivo_check" CHECK ("motivo" IS NULL OR char_length("motivo") BETWEEN 1 AND 200)
);

-- CreateIndex: a lista le os mais recentes do escritorio.
CREATE INDEX "LembreteAdmissaoEnviado_escritorioId_enviadoEm_idx" ON "LembreteAdmissaoEnviado"("escritorioId", "enviadoEm");

-- AddForeignKey: escritorio sempre existe; admissao do mesmo escritorio (FK composta).
ALTER TABLE "ConfigLembreteAdmissao" ADD CONSTRAINT "ConfigLembreteAdmissao_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LembreteAdmissaoEnviado" ADD CONSTRAINT "LembreteAdmissaoEnviado_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LembreteAdmissaoEnviado" ADD CONSTRAINT "LembreteAdmissaoEnviado_admissaoId_escritorioId_fkey" FOREIGN KEY ("admissaoId", "escritorioId") REFERENCES "Admissao"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). REVOKE ALL antes do GRANT zera qualquer heranca.
-- Config: le, cria e atualiza so as colunas da regra. Historico: le e acrescenta (nunca muda nem apaga).
REVOKE ALL ON "ConfigLembreteAdmissao" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "ConfigLembreteAdmissao" TO praxis_rh_app;
GRANT UPDATE ("ativo", "canal", "dias", "repetirACadaDias", "hora", "atualizadoEm") ON "ConfigLembreteAdmissao" TO praxis_rh_app;

REVOKE ALL ON "LembreteAdmissaoEnviado" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "LembreteAdmissaoEnviado" TO praxis_rh_app;

-- RLS ENABLE + FORCE. NULLIF: sem contexto = zero linhas. WITH CHECK: nao grava linha de outro escritorio.
ALTER TABLE "ConfigLembreteAdmissao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ConfigLembreteAdmissao" FORCE ROW LEVEL SECURITY;
ALTER TABLE "LembreteAdmissaoEnviado" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LembreteAdmissaoEnviado" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "ConfigLembreteAdmissao" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
CREATE POLICY tenant_isolation ON "LembreteAdmissaoEnviado" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
