-- Tabelas legais como dado versionado (design da folha, secao 7). O runtime so le; escrever e
-- migration do dono (policies de escrita TO praxis_rh_owner + nenhum grant de escrita ao app).
--
-- Seed 2026 conferido em fonte oficial em 2026-12-07 (proibido copiar de fonte secundaria):
-- - INSS/mínimo/teto/salário-família: PORTARIA INTERMINISTERIAL MPS/MF N° 13, DE 9 DE JANEIRO DE
--   2026 (DOU 12/01/2026, edicao 7, secao 1, pagina 58): minimo R$ 1.621,00; teto R$ 8.475,55;
--   faixas 7,5% / 9% (ded. 24,32) / 12% (ded. 111,40) / 14% (ded. 198,49); salario-familia cota
--   R$ 67,54 ate remuneracao de R$ 1.980,38 (art. 4°). Confirmao tambem na pagina oficial do
--   INSS "Valor limite para direito ao salario-familia" (gov.br/inss, atualizada 06/02/2026).
-- - IRRF progressiva mensal 2026: Lei n° 15.191/2025 (tabela de maio/2025, inalterada para 2026)
--   e pagina "Tributacao de 2026" da Receita Federal
--   (gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026): faixas 7,5% (182,16)
--   / 15% (394,16) / 22,5% (675,49) / 27,5% (908,73); deducao por dependente R$ 189,59;
--   desconto simplificado mensal R$ 607,20.
-- - Redutor do IRRF: LEI N° 15.270, DE 26 DE NOVEMBRO DE 2025 (art. 3°-A da Lei n° 9.250/1995,
--   planalto.gov.br): ate R$ 5.000,00 reducao de ate R$ 312,89 zerando o imposto; de R$ 5.000,01
--   a R$ 7.350,00 reducao = 978,62 - 0,133145 x RENDIMENTO tributavel; acima de R$ 7.350,00 nada.
--   Os golden tests src/folha/regras/tabelas.spec.ts usam os exemplos publicados pela RFB.
-- Valores em centavos (inteiro). Aliquotas em pontos base (bps): 750 = 7,5%.

-- CreateTable
CREATE TABLE "TabelaLegal" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT,
    "tipo" TEXT NOT NULL,
    "de" DATE NOT NULL,
    "ate" DATE,
    "parametros" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TabelaLegal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaixaTabela" (
    "id" TEXT NOT NULL,
    "tabelaId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "ateCentavos" INTEGER,
    "aliquotaBps" INTEGER NOT NULL,
    "deducaoCentavos" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FaixaTabela_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TabelaLegal_tipo_de_key" ON "TabelaLegal"("tipo", "de");

-- CreateIndex
CREATE INDEX "TabelaLegal_escritorioId_tipo_idx" ON "TabelaLegal"("escritorioId", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "FaixaTabela_tabelaId_ordem_key" ON "FaixaTabela"("tabelaId", "ordem");

-- AddForeignKey
ALTER TABLE "FaixaTabela" ADD CONSTRAINT "FaixaTabela_tabelaId_fkey" FOREIGN KEY ("tabelaId") REFERENCES "TabelaLegal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app): so SELECT. Escrita e exclusiva do dono (migrations).
REVOKE ALL ON "TabelaLegal" FROM praxis_rh_app;
GRANT SELECT ON "TabelaLegal" TO praxis_rh_app;
REVOKE ALL ON "FaixaTabela" FROM praxis_rh_app;
GRANT SELECT ON "FaixaTabela" TO praxis_rh_app;

-- RLS ENABLE + FORCE. Linha nacional (escritorioId NULL) e visivel a todos os contextos;
-- futuro override por escritorio obedece o isolamento de sempre. Escrita: somente praxis_rh_owner.
ALTER TABLE "TabelaLegal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TabelaLegal" FORCE ROW LEVEL SECURITY;

CREATE POLICY leitura ON "TabelaLegal" FOR SELECT USING (
  "escritorioId" IS NULL
  OR "escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), '')
);

CREATE POLICY dono_insere ON "TabelaLegal" FOR INSERT TO praxis_rh_owner WITH CHECK (true);
CREATE POLICY dono_edita ON "TabelaLegal" FOR UPDATE TO praxis_rh_owner USING (true) WITH CHECK (true);
CREATE POLICY dono_apaga ON "TabelaLegal" FOR DELETE TO praxis_rh_owner USING (true);

ALTER TABLE "FaixaTabela" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FaixaTabela" FORCE ROW LEVEL SECURITY;

CREATE POLICY leitura ON "FaixaTabela" FOR SELECT USING (true);

CREATE POLICY dono_insere ON "FaixaTabela" FOR INSERT TO praxis_rh_owner WITH CHECK (true);
CREATE POLICY dono_edita ON "FaixaTabela" FOR UPDATE TO praxis_rh_owner USING (true) WITH CHECK (true);
CREATE POLICY dono_apaga ON "FaixaTabela" FOR DELETE TO praxis_rh_owner USING (true);

-- Seed 2026 (fontes no cabecalho desta migration). ids legiveis de proposito: sao dados, nao lixo.
-- `ate` fecha 31/12/2026 de proposito: tabela de ano sem sucessora = competencia do ano seguinte
-- cai em "sem tabela para a competencia" (falha fechada; tabela nova do ano e migration nova).
INSERT INTO "TabelaLegal" ("id", "escritorioId", "tipo", "de", "ate", "parametros") VALUES
  ('tabelalegal-inss-2026',         NULL, 'INSS',             '2026-01-01', '2026-12-31', '{"teto": 847555}'),
  ('tabelalegal-irrf-2026',         NULL, 'IRRF_MENSAL',      '2026-01-01', '2026-12-31', '{"deducaoPorDependente": 18959, "descontoSimplificado": 60720, "redutor": {"zeraAteRendimento": 500000, "limiteCredito": 31289, "corteRendimento": 735000, "constante": 97862, "fatorPorMilhao": 133145}}'),
  ('tabelalegal-minimo-2026',       NULL, 'MINIMO',           '2026-01-01', '2026-12-31', '{"valor": 162100}'),
  ('tabelalegal-sfam-2026',         NULL, 'SALARIO_FAMILIA',  '2026-01-01', '2026-12-31', '{"teto": 198038, "valor": 6754}');

-- Faixas INSS 2026 (Portaria MPS/MF 13/2026).
INSERT INTO "FaixaTabela" ("id", "tabelaId", "ordem", "ateCentavos", "aliquotaBps", "deducaoCentavos") VALUES
  ('inss-2026-1', 'tabelalegal-inss-2026', 1, 162100,  750,     0),
  ('inss-2026-2', 'tabelalegal-inss-2026', 2, 290284,  900,  2432),
  ('inss-2026-3', 'tabelalegal-inss-2026', 3, 435427, 1200, 11140),
  ('inss-2026-4', 'tabelalegal-inss-2026', 4, 847555, 1400, 19849);

-- Faixas IRRF mensal 2026 (Lei 15.191/2025; ultima faixa sem teto).
INSERT INTO "FaixaTabela" ("id", "tabelaId", "ordem", "ateCentavos", "aliquotaBps", "deducaoCentavos") VALUES
  ('irrf-2026-1', 'tabelalegal-irrf-2026', 1, 242880,    0,     0),
  ('irrf-2026-2', 'tabelalegal-irrf-2026', 2, 282665,  750, 18216),
  ('irrf-2026-3', 'tabelalegal-irrf-2026', 3, 375105, 1500, 39416),
  ('irrf-2026-4', 'tabelalegal-irrf-2026', 4, 466468, 2250, 67549),
  ('irrf-2026-5', 'tabelalegal-irrf-2026', 5, NULL,   2750, 90873);
