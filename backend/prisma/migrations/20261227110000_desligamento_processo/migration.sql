-- DP fase 4 (bloco H): processo de desligamento assistido + rework da ancora do checklist +
-- origem DESLIGAMENTO_PRAZO no motor 18. Uma migration porque as tres partes se casam: sem a
-- ancora tipada do checklist o DESLIGAMENTO nao instancia, e sem a origem a fonte nao grava.

-- 1) DesligamentoProcesso: um por vinculo com fato. PK composta (escritorioId, vinculoId): o
-- processo E o vinculo, nao precisa de id proprio. Estado so sai de ABERTO com pagamento
-- registrado; os carimbos acompanham o estado (CHECK). Sem DELETE de runtime: vinculo reaberto
-- deixa a linha atras (invisivel ao painel, que nasce dos vinculos; historico auditavel).
CREATE TABLE "DesligamentoProcesso" (
    "escritorioId" TEXT NOT NULL,
    "vinculoId" TEXT NOT NULL,
    "dataFato" DATE NOT NULL,
    "motivo" TEXT,
    "pagoEm" DATE,
    "estado" TEXT NOT NULL DEFAULT 'ABERTO',
    "concluidoEm" TIMESTAMP(3),
    "concluidoPorId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DesligamentoProcesso_pkey" PRIMARY KEY ("escritorioId", "vinculoId"),
    CONSTRAINT "DesligamentoProcesso_estado_check" CHECK ("estado" IN ('ABERTO', 'CONCLUIDO')),
    CONSTRAINT "DesligamentoProcesso_motivo_check" CHECK ("motivo" IS NULL OR "motivo" IN ('SEM_JUSTA_CAUSA', 'JUSTA_CAUSA', 'RESCISAO_INDIRETA', 'PEDIDO_DEMISSAO', 'RESCISAO_ACORDO', 'CONTRATO_ENCERRADO', 'APOSENTADORIA')),
    CONSTRAINT "DesligamentoProcesso_carimbos_check" CHECK (("estado" = 'ABERTO') = ("concluidoEm" IS NULL AND "concluidoPorId" IS NULL))
);

CREATE INDEX "DesligamentoProcesso_escritorioId_estado_idx" ON "DesligamentoProcesso"("escritorioId", "estado");
-- Espelho da PK na ordem da relacao 1:1 com Vinculo (exigido pelo Prisma; mesmo conjunto de colunas).
CREATE UNIQUE INDEX "DesligamentoProcesso_vinculoId_escritorioId_key" ON "DesligamentoProcesso"("vinculoId", "escritorioId");

ALTER TABLE "DesligamentoProcesso" ADD CONSTRAINT "DesligamentoProcesso_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DesligamentoProcesso" ADD CONSTRAINT "DesligamentoProcesso_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DesligamentoProcesso" ADD CONSTRAINT "DesligamentoProcesso_concluidoPorId_escritorioId_fkey" FOREIGN KEY ("concluidoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Sync-on-demand escreve (insert do painel, reancoragem com reset, PUTs): UPDATE pelas colunas
-- do processo, jamais DELETE. DataFato entra no UPDATE porque a reancoragem troca a ancora.
REVOKE ALL ON "DesligamentoProcesso" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "DesligamentoProcesso" TO praxis_rh_app;
GRANT UPDATE ("dataFato", "motivo", "pagoEm", "estado", "concluidoEm", "concluidoPorId", "atualizadoEm") ON "DesligamentoProcesso" TO praxis_rh_app;

ALTER TABLE "DesligamentoProcesso" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DesligamentoProcesso" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "DesligamentoProcesso" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- 2) Checklist: a ancora deixa de ser a FK de eventoId para Admissao (que impedia
-- DESLIGAMENTO) e passa a colunas tipadas por evento. eventoId continua a chave logica da
-- unique composta (ADMISSAO: id da admissao; DESLIGAMENTO: <vinculoId>#<data do fato>, para
-- o segundo desligamento do mesmo vinculo instancear checklist novo e o antigo ficar como
-- historia). A unique existente nao muda.
ALTER TABLE "Checklist" DROP CONSTRAINT "Checklist_eventoId_escritorioId_fkey";

ALTER TABLE "Checklist" ADD COLUMN "admissaoId" TEXT;
ALTER TABLE "Checklist" ADD COLUMN "vinculoId" TEXT;

-- Data migration: o que existe hoje e todo ADMISSAO com eventoId = id da admissao.
-- A tabela tem FORCE ROW LEVEL SECURITY e a migration roda como dono sem escritorio no contexto:
-- sem soltar a trava o UPDATE nao enxerga linha nenhuma e a CHECK abaixo falha em producao
-- (foi o que aconteceu no deploy da v0.6.0). A troca e a volta ficam na mesma transacao.
ALTER TABLE "Checklist" NO FORCE ROW LEVEL SECURITY;
UPDATE "Checklist" SET "admissaoId" = "eventoId" WHERE "evento" = 'ADMISSAO';
ALTER TABLE "Checklist" FORCE ROW LEVEL SECURITY;

ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_admissaoId_escritorioId_fkey" FOREIGN KEY ("admissaoId", "escritorioId") REFERENCES "Admissao"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_vinculoId_escritorioId_fkey" FOREIGN KEY ("vinculoId", "escritorioId") REFERENCES "Vinculo"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Checklist" DROP CONSTRAINT "Checklist_evento_check";
ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_evento_check" CHECK ("evento" IN ('ADMISSAO', 'DESLIGAMENTO'));

-- O evento e a coluna preenchida casam no banco (a instancia nunca nasce meio-tipada).
ALTER TABLE "Checklist" ADD CONSTRAINT "Checklist_evento_coluna_check" CHECK (
  ("evento" = 'ADMISSAO' AND "admissaoId" IS NOT NULL AND "vinculoId" IS NULL)
  OR ("evento" = 'DESLIGAMENTO' AND "vinculoId" IS NOT NULL AND "admissaoId" IS NULL)
);

-- 3) Motor 18: origem nova (a lista e a mesma de ORIGENS_PENDENCIA no codigo).
ALTER TABLE "PendenciaRegra" DROP CONSTRAINT "PendenciaRegra_origem_check";
ALTER TABLE "PendenciaRegra" ADD CONSTRAINT "PendenciaRegra_origem_check" CHECK ("origem" IN (
  'DOCUMENTO_VENCENDO',
  'ATESTADO_SOMA',
  'AFASTAMENTO_PRAZO',
  'CHECKLIST_PASSO_VENCIDO',
  'ASO_VENCENDO',
  'ASO_RETORNO',
  'CAT_PRAZO',
  'AUSENCIA_EM_FERIAS',
  'FOLHA_MESTRE_INCOMPLETO',
  'FOLHA_ATRASADA',
  'OBRIGACAO_VENCENDO',
  'FOLHA_TETO_HE',
  'DESLIGAMENTO_PRAZO'
));
