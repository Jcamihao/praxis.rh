-- Rota publica do candidato (R1, Task 5). O candidato chega so com o token; a linha do link e achada pelo
-- hash do token, sem contexto de escritorio. Sem app.link_hash na transacao, a comparacao nao casa nunca.
-- So SELECT: escrever no link (usadoEm) acontece depois de assumir o escritorio lido da linha, sob tenant_isolation.
-- Mesmo padrao de sessao_por_hash (migration de Sessao).

CREATE POLICY link_por_hash ON "LinkCandidato" FOR SELECT
  USING ("hashToken" = NULLIF(current_setting('app.link_hash', true), ''));
