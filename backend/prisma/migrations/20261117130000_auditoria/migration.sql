-- Trilha de auditoria (tarefa 4): quem (escritorio e usuario do contexto) fez o que (acao, alvo)
-- e quando, SEM conteudo, nome, e-mail nem IP. Somente-acrescentar: praxis_rh_app so tem SELECT e
-- INSERT, e um trigger barra UPDATE, DELETE e TRUNCATE ate para o dono da tabela.

-- CreateTable
CREATE TABLE "Auditoria" (
    "id" TEXT NOT NULL,
    "escritorioId" TEXT NOT NULL,
    "usuarioId" TEXT,
    "acao" TEXT NOT NULL,
    "alvo" TEXT NOT NULL,
    "em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Auditoria_escritorioId_em_idx" ON "Auditoria"("escritorioId", "em");

-- AddForeignKey: escritorio sempre existe.
ALTER TABLE "Auditoria" ADD CONSTRAINT "Auditoria_escritorioId_fkey" FOREIGN KEY ("escritorioId") REFERENCES "Escritorio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey: FK composta (usuarioId, escritorioId). Com usuarioId NULL o MATCH SIMPLE do
-- Postgres pula a checagem: e o esperado (ator de sistema ou candidato).
ALTER TABLE "Auditoria" ADD CONSTRAINT "Auditoria_usuarioId_escritorioId_fkey" FOREIGN KEY ("usuarioId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 1) Privilegios: zera o que o DEFAULT PRIVILEGES der e so le e acrescenta.
REVOKE ALL ON "Auditoria" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Auditoria" TO praxis_rh_app;

-- 2) RLS ENABLE + FORCE. Sem contexto de escritorio, zero linhas (NULLIF, como nas outras tabelas).
ALTER TABLE "Auditoria" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Auditoria" FORCE ROW LEVEL SECURITY;

-- INSERT: escritorio E usuario do contexto (ninguem grava em nome de outro). Com usuario no
-- contexto, usuarioId NULL e barrado; sem usuario no contexto, so NULL passa.
CREATE POLICY auditoria_insert ON "Auditoria" FOR INSERT
  WITH CHECK ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), '')
    AND "usuarioId" IS NOT DISTINCT FROM NULLIF(current_setting('app.current_usuario_id', true), ''));

-- SELECT: so o escritorio do contexto. O papel por rota vem depois, na camada da aplicacao.
CREATE POLICY auditoria_select ON "Auditoria" FOR SELECT
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- 3) So o dono (praxis_rh_owner) alcanca linhas para UPDATE/DELETE, e so do escritorio do
--    contexto. Sem estas policies o FORCE RLS deixaria o UPDATE/DELETE do dono afetar 0 linhas e o
--    trigger abaixo nunca dispararia. A barreira real e o trigger, nao a policy.
CREATE POLICY auditoria_dono_update ON "Auditoria" FOR UPDATE TO praxis_rh_owner
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));
CREATE POLICY auditoria_dono_delete ON "Auditoria" FOR DELETE TO praxis_rh_owner
  USING ("escritorioId" = NULLIF(current_setting('app.current_escritorio_id', true), ''));

-- 4) Trigger: UPDATE, DELETE e TRUNCATE levantam excecao. Unico desvio: DELETE feito pelo DONO
--    da tabela com app.limpeza_de_teste = '1' na transacao (so a limpeza das suites, em
--    test/acesso-owner.ts). praxis_rh_app nao e dono e nao tem DELETE, entao nunca usa o desvio.
CREATE FUNCTION auditoria_somente_acrescentar() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_setting('app.limpeza_de_teste', true) = '1'
     AND current_user = (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = TG_RELID) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Auditoria é somente acrescentar (% barrado)', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER auditoria_barreira_linha BEFORE UPDATE OR DELETE ON "Auditoria"
  FOR EACH ROW EXECUTE FUNCTION auditoria_somente_acrescentar();
CREATE TRIGGER auditoria_barreira_truncate BEFORE TRUNCATE ON "Auditoria"
  FOR EACH STATEMENT EXECUTE FUNCTION auditoria_somente_acrescentar();
