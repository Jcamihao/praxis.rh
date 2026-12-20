-- Cobranca (gateway de pagamento). Tabelas novas: so CREATE, sem UPDATE/DELETE de dado existente.
-- Assinatura: o app le; a escrita e do papel dono (CLI/job). Fatura: o app le e so muda situacao e pagaEm.
-- EventoPagamento: so o contexto do webhook/job (GUC app.contexto_pagamento) le ou grava.
-- Guarda o hash do corpo do evento, nunca o corpo. Nada de cartao, chave de API ou segredo.

CREATE TABLE "Assinatura" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "plano" TEXT NOT NULL,
    "situacao" TEXT NOT NULL,
    "periodoAte" DATE,
    "gatewayClienteRef" TEXT,
    "canceladaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Assinatura_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Assinatura_situacao_check" CHECK ("situacao" IN ('TESTE', 'ATIVA', 'CANCELADA'))
);

CREATE UNIQUE INDEX "Assinatura_id_escritorioId_key" ON "Assinatura"("id", "escritorioId");
CREATE UNIQUE INDEX "Assinatura_escritorioId_key" ON "Assinatura"("escritorioId");

CREATE TABLE "Fatura" (
    "id" TEXT NOT NULL,
    "assinaturaId" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "competencia" DATE NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "vencimentoEm" DATE NOT NULL,
    "situacao" TEXT NOT NULL DEFAULT 'ABERTA',
    "gatewayRef" TEXT,
    "urlPagamento" TEXT,
    "pagaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Fatura_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Fatura_valor_check" CHECK ("valorCentavos" >= 1 AND "valorCentavos" <= 2147483647),
    CONSTRAINT "Fatura_situacao_check" CHECK ("situacao" IN ('ABERTA', 'PAGA', 'VENCIDA', 'CANCELADA')),
    CONSTRAINT "Fatura_paga_check" CHECK ("situacao" <> 'PAGA' OR "pagaEm" IS NOT NULL)
);

CREATE UNIQUE INDEX "Fatura_assinaturaId_competencia_key" ON "Fatura"("assinaturaId", "competencia");
CREATE UNIQUE INDEX "Fatura_gatewayRef_key" ON "Fatura"("gatewayRef");

CREATE TABLE "EventoPagamento" (
    "id" TEXT NOT NULL,
    "eventoExternoId" TEXT NOT NULL,
    "tipo" TEXT,
    "escritorioId" TEXT,
    "faturaId" TEXT,
    "corpoHash" TEXT NOT NULL,
    "recebidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processadoEm" TIMESTAMP(3),

    CONSTRAINT "EventoPagamento_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EventoPagamento_eventoExternoId_key" ON "EventoPagamento"("eventoExternoId");

ALTER TABLE "Assinatura" ADD CONSTRAINT "Assinatura_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Fatura" ADD CONSTRAINT "Fatura_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Fatura" ADD CONSTRAINT "Fatura_assinaturaId_escritorioId_fkey" FOREIGN KEY ("assinaturaId", "escritorioId") REFERENCES "Assinatura"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventoPagamento" ADD CONSTRAINT "EventoPagamento_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EventoPagamento" ADD CONSTRAINT "EventoPagamento_faturaId_fkey" FOREIGN KEY ("faturaId") REFERENCES "Fatura"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "Assinatura", "Fatura", "EventoPagamento" FROM praxis_rh_app;
GRANT SELECT ON "Assinatura" TO praxis_rh_app;
GRANT SELECT ON "Fatura" TO praxis_rh_app;
GRANT UPDATE ("situacao", "pagaEm") ON "Fatura" TO praxis_rh_app;
GRANT SELECT, INSERT ON "EventoPagamento" TO praxis_rh_app;
GRANT UPDATE ("processadoEm") ON "EventoPagamento" TO praxis_rh_app;

ALTER TABLE "Assinatura" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Assinatura" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Assinatura" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

ALTER TABLE "Fatura" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Fatura" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Fatura" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- Sem GUC de contexto (webhook ou job), a linha nao existe para ninguem: nem para o papel app.
ALTER TABLE "EventoPagamento" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EventoPagamento" FORCE ROW LEVEL SECURITY;
CREATE POLICY contexto_pagamento ON "EventoPagamento" FOR ALL
  USING (NULLIF(current_setting('app.contexto_pagamento', true), '') IN ('webhook', 'job'))
  WITH CHECK (NULLIF(current_setting('app.contexto_pagamento', true), '') IN ('webhook', 'job'));
