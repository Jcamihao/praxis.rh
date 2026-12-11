-- Periodicidade do periodico NR-7 (design fase 2, task 2): o prazo e DADO, linha da tabela.
-- Tabela de sistema GLOBAL (sem escritorioId): seed por esta migration, SELECT only ao app —
-- override por empresa e a rota dele (PeriodicidadeOverride) vao na task 7.
CREATE TABLE "TabelaPeriodicidade" (
    "codigo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "mesesValidade" SMALLINT NOT NULL,
    CONSTRAINT "TabelaPeriodicidade_pkey" PRIMARY KEY ("codigo"),
    CONSTRAINT "TabelaPeriodicidade_codigo_check" CHECK ("codigo" IN ('PERIODICO_PADRAO', 'PERIODICO_EXPOSTO')),
    CONSTRAINT "TabelaPeriodicidade_meses_check" CHECK ("mesesValidade" > 0)
);

REVOKE ALL ON "TabelaPeriodicidade" FROM praxis_rh_app;
GRANT SELECT ON "TabelaPeriodicidade" TO praxis_rh_app;

INSERT INTO "TabelaPeriodicidade" ("codigo", "descricao", "mesesValidade") VALUES
  ('PERIODICO_PADRAO', 'Periodico NR-7: 2 anos', 24),
  ('PERIODICO_EXPOSTO', 'Periodico NR-7: 1 ano com exposicao classificada', 12);
