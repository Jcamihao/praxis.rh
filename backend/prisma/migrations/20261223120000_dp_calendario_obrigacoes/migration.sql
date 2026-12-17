-- DP fase 3 (bloco E): calendario de obrigacoes por empresa e competencia. As obrigacoes em si
-- sao a tabela OBRIGACOES (nacional, item 11); aqui mora so o estado por empresa/mes
-- (A_FAZER -> CONFERIDO -> TRANSMITIDO) com responsavel, substituto e carimbos. Os CHECKs de
-- carimbo dao dente a regra "feito sem conferencia nao conta": sem conferido nao ha transmitido,
-- e A_FAZER nao carimba nada. Espelham src/dp/regras/calendario.ts.
-- Rotulo e vencimento congelados na materializacao: retificacao da tabela nao reescreve historico.

CREATE TABLE "ObrigacaoCalendario" (
    "empresaClienteId" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "competencia" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "rotulo" TEXT NOT NULL,
    "vencimento" TIMESTAMP(3) NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'A_FAZER',
    "responsavelId" TEXT,
    "substitutoId" TEXT,
    "conferidoEm" TIMESTAMP(3),
    "conferidoPorId" TEXT,
    "transmitidoEm" TIMESTAMP(3),
    "transmitidoPorId" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ObrigacaoCalendario_pkey" PRIMARY KEY ("empresaClienteId","escritorioId","competencia","codigo"),
    CONSTRAINT "ObrigacaoCalendario_estado_check" CHECK ("estado" IN ('A_FAZER','CONFERIDO','TRANSMITIDO')),
    CONSTRAINT "ObrigacaoCalendario_competencia_check" CHECK ("competencia" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    CONSTRAINT "ObrigacaoCalendario_carimbos_check" CHECK (
      ("estado" = 'A_FAZER' AND "conferidoEm" IS NULL AND "conferidoPorId" IS NULL AND "transmitidoEm" IS NULL AND "transmitidoPorId" IS NULL)
      OR ("estado" = 'CONFERIDO' AND "conferidoEm" IS NOT NULL AND "conferidoPorId" IS NOT NULL AND "transmitidoEm" IS NULL AND "transmitidoPorId" IS NULL)
      OR ("estado" = 'TRANSMITIDO' AND "conferidoEm" IS NOT NULL AND "conferidoPorId" IS NOT NULL AND "transmitidoEm" IS NOT NULL AND "transmitidoPorId" IS NOT NULL)
    )
);

CREATE INDEX "ObrigacaoCalendario_escritorioId_competencia_idx" ON "ObrigacaoCalendario"("escritorioId","competencia");

ALTER TABLE "ObrigacaoCalendario" ADD CONSTRAINT "ObrigacaoCalendario_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ObrigacaoCalendario" ADD CONSTRAINT "ObrigacaoCalendario_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId","escritorioId") REFERENCES "EmpresaCliente"("id","escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ObrigacaoCalendario" ADD CONSTRAINT "ObrigacaoCalendario_responsavelId_escritorioId_fkey" FOREIGN KEY ("responsavelId","escritorioId") REFERENCES "Usuario"("id","escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ObrigacaoCalendario" ADD CONSTRAINT "ObrigacaoCalendario_substitutoId_escritorioId_fkey" FOREIGN KEY ("substitutoId","escritorioId") REFERENCES "Usuario"("id","escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ObrigacaoCalendario" ADD CONSTRAINT "ObrigacaoCalendario_conferidoPorId_escritorioId_fkey" FOREIGN KEY ("conferidoPorId","escritorioId") REFERENCES "Usuario"("id","escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ObrigacaoCalendario" ADD CONSTRAINT "ObrigacaoCalendario_transmitidoPorId_escritorioId_fkey" FOREIGN KEY ("transmitidoPorId","escritorioId") REFERENCES "Usuario"("id","escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "ObrigacaoCalendario" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "ObrigacaoCalendario" TO praxis_rh_app;
-- Chave (empresa/competencia/codigo), rotulo e vencimento sao imutaveis por aqui.
GRANT UPDATE ("estado","responsavelId","substitutoId","conferidoEm","conferidoPorId","transmitidoEm","transmitidoPorId","atualizadoEm") ON "ObrigacaoCalendario" TO praxis_rh_app;

ALTER TABLE "ObrigacaoCalendario" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ObrigacaoCalendario" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ObrigacaoCalendario" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
