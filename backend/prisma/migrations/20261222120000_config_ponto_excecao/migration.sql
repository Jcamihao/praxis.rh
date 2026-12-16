-- Registro por excecao (caminho C da pesquisa da Portaria 671/2021, 16/12/2026):
-- um registro de jornada SEM marcacao diaria para empregadores com ate 20 empregados
-- (CLT art. 74, par. 4o). Uma linha por empresa: o flag diz que a empresa adota o
-- regime e a declaracao guarda a forma exigida pelo par. 4o (acordo escrito ou
-- convencao/acordo coletivo que autoriza o registro por excecao). Sem dado sensivel.
-- O limite de 20 e verificado ao ativar e em toda leitura; acima dele o regime nao
-- vale (a lei exige marcacao) e o ponto se comporta como se nao existisse config.
-- Sem DELETE: desativar e UPDATE de ativo=false (a declaracao fica para auditoria).

CREATE TABLE "ConfigPontoExcecao" (
    "empresaClienteId" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "declaracao" TEXT NOT NULL,
    "atualizadoPorId" TEXT NOT NULL,
    "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConfigPontoExcecao_pkey" PRIMARY KEY ("empresaClienteId", "escritorioId"),
    CONSTRAINT "ConfigPontoExcecao_declaracao_check" CHECK (char_length("declaracao") BETWEEN 10 AND 500)
);

ALTER TABLE "ConfigPontoExcecao" ADD CONSTRAINT "ConfigPontoExcecao_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ConfigPontoExcecao" ADD CONSTRAINT "ConfigPontoExcecao_empresaClienteId_escritorioId_fkey" FOREIGN KEY ("empresaClienteId", "escritorioId") REFERENCES "EmpresaCliente"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ConfigPontoExcecao" ADD CONSTRAINT "ConfigPontoExcecao_atualizadoPorId_escritorio_fkey" FOREIGN KEY ("atualizadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

REVOKE ALL ON "ConfigPontoExcecao" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "ConfigPontoExcecao" TO praxis_rh_app;
-- UPDATE so das colunas que a API mexe (chave composta imutavel por aqui; RLS ja confere o escritorio).
GRANT UPDATE ("ativo", "declaracao", "atualizadoPorId", "atualizadoEm") ON "ConfigPontoExcecao" TO praxis_rh_app;

ALTER TABLE "ConfigPontoExcecao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ConfigPontoExcecao" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ConfigPontoExcecao" FOR ALL
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''))
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
