-- Tabela de prazos do afastamento (spec DP, bloco D): o prazo e DADO, linha da tabela do MOS.
-- Tabela de sistema GLOBAL (sem escritorioId): seed por esta migration, SELECT only ao app —
-- override por empresa e CRUD por rota sao da fase 3 (registrado no CONTRATO-DP).
CREATE TABLE "TabelaPrazoAfastamento" (
    "codigo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "calc" TEXT NOT NULL,
    "janelaDias" SMALLINT,
    CONSTRAINT "TabelaPrazoAfastamento_pkey" PRIMARY KEY ("codigo"),
    CONSTRAINT "TabelaPrazoAfastamento_codigo_check" CHECK ("codigo" IN ('CONCESSAO_MAIOR_15', 'CONCESSAO_ATE_15', 'SOMATORIO_60', 'NOVA_DOENCA_NO_PRAZO', 'FIM_AFASTAMENTO')),
    CONSTRAINT "TabelaPrazoAfastamento_calc_check" CHECK ("calc" IN ('DIA_16_DA_OCORRENCIA', 'DIA_15_MES_SEGUINTE', 'PRIMEIRO_DIA_DO_EVENTO')),
    CONSTRAINT "TabelaPrazoAfastamento_janela_check" CHECK ("janelaDias" IS NULL OR "janelaDias" > 0)
);

REVOKE ALL ON "TabelaPrazoAfastamento" FROM praxis_rh_app;
GRANT SELECT ON "TabelaPrazoAfastamento" TO praxis_rh_app;

INSERT INTO "TabelaPrazoAfastamento" ("codigo", "descricao", "calc", "janelaDias") VALUES
  ('CONCESSAO_MAIOR_15', 'Concessao acima de 15 dias: ate o dia 16 da ocorrencia', 'DIA_16_DA_OCORRENCIA', NULL),
  ('CONCESSAO_ATE_15', 'Concessao ate 15 dias: ate o dia 15 do mes seguinte', 'DIA_15_MES_SEGUINTE', NULL),
  ('SOMATORIO_60', 'Somatorio de 60 dias: ate o dia 15 do mes seguinte ao retorno', 'DIA_15_MES_SEGUINTE', 60),
  ('NOVA_DOENCA_NO_PRAZO', 'Retorno com nova doenca no prazo: ate o primeiro dia do evento', 'PRIMEIRO_DIA_DO_EVENTO', 60),
  ('FIM_AFASTAMENTO', 'Fim de afastamento: ate o dia 15 do mes seguinte ao retorno', 'DIA_15_MES_SEGUINTE', NULL);
