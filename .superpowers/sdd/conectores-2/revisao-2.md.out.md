# Revisão 2 item 2 (AjusteTardio), sonnet. Somente leitura, nada executado.

As 2 ALTAS da rodada 1: RESOLVIDAS. Sem ALTA nova.

## MÉDIA
1. marcacoes.service.ts:262-275 (registrarAjusteTardio) + ponto-tardio.e2e-spec.ts: atomicidade (falha no insert desfaz a batida) só provada por leitura, sem teste. Correção: e2e com spy em tx.ajusteTardio.create lançando erro, conferir PUT 5xx e MarcacaoPonto inalterada.
2. migration.sql / schema.prisma:528-541: AjusteTardio não guarda usuarioId. Quem ajustou só sai cruzando com auditoria (dia+vinculo). Correção: coluna usuarioId (FK) preenchida no insert; ou aceitar e registrar no handoff que a auditoria é a fonte do autor.

## BAIXA
3. competencias.service.ts:704-718: período filtra só por criadoEm. Ajuste em mês M numa competência fechada M, consolidado de M recalculado depois do fechamento (se permitido) contaria o próprio mês. Correção: filtrar competencia < AAAA-MM do período (ou documentar que consolidar só roda em ABERTA).
4. ponto-tardio.e2e-spec.ts:60,164: reabrirSpy nunca reiniciado e PUT/DELETE nunca chamaria reabrir de qualquer jeito; prova fraca contra mutante "reabrir + restaurar". estadoDaFolha igual antes/depois cobre o mutante de apagar linha de folha. Correção: aceitável; opcional spy também em fechar/abrir.
5. Sem teste de mutante lt/lte e sem teste de fronteira de início do período (00:00 SP do 1º dia vs 23:59 SP do dia anterior). Correção: 2 registros de borda no teste de fronteira.
6. DELETE 204->200 só no relatorio.md; sem doc de comportamento aceito no repo (regra do dono). Correção: 1 linha no handoff/docs.
7. competencias.service.spec.ts: só adiciona mock ajusteTardio.findMany vazio; ajustesTardiosDoPeriodo/aplicarConvenios sem unit direto (cobertos só por e2e).

## Confirmado com arquivo:linha
1. Exclusão: marcacoes.service.ts:246-273. travarVinculo (FOR UPDATE) -> deleteMany -> auditoria -> create AjusteTardio, tudo no tx do tenant.run (tx, não prisma global; registrarAjusteTardio recebe tx:262-276). Falha no insert propaga e a transação inteira desfaz a exclusão. Consolidado seguinte lê AjusteTardio (competencias.service.ts:704-718), não MarcacaoPonto: conta mesmo sem a linha. No-op (sem linha) retorna tardia null e não registra (:246).
2. Contagem: ajustes-tardios.ts resumirAjustesTardios usa Set de dias por vínculo (distintos). Período: gte inicioDoDiaEmSaoPaulo(de), lt inicioDoDiaEmSaoPaulo(ate+1) (datas.ts:55-58, offset SP, não UTC). 22:30 SP = 01:30 UTC do dia seguinte cai no mês certo (teste de fronteira cobre 22:30, 23:59:59, 00:00 do seguinte). Ajuste antigo tem criadoEm fixo e a tabela é imutável (sem UPDATE): não recontado em mês posterior (e2e :170-185). Competência afetada (campo competencia) separada da consolidada (criadoEm): avisos listam a afetada, ordenada.
3. Migration: ENABLE+FORCE RLS, policy tenant_isolation USING + WITH CHECK com NULLIF(current_setting(...)) igual a ponto/migration.sql:131-137; REVOKE ALL + GRANT SELECT,INSERT; CHECK tipo e CHECK competencia (regex AAAA-MM); FK escritorio e FK composta (vinculoId,escritorioId) -> Vinculo(id,escritorioId); índice (escritorioId,vinculoId,criadoEm). Sem rastro de tardiaDaCompetencia em schema, src, test; diretório 20261221120000_marcacao_tardia não existe mais; ponto-rls.e2e sem a coluna antiga. Isolamento provado em ponto-rls.e2e-spec.ts: lista TABELAS (:17), outro escritório não lê (:161), grants UPDATE/DELETE false e INSERT true (:286).
4. Recibo: PUT devolve {...marcacao, tardia} (:206-218), DELETE devolve {tardia}; tardia vem da mesma consulta usada para gravar o registro (competenciaTardia, mesma variável). 204->200: controller sem @HttpCode (default 200); front ignora corpo (revisão 1).
5. Dado: só ids, dia, competencia, tipo, criadoEm. Sem dado pessoal. Auditoria dos eventos: PUT e DELETE já auditam a marcação (:190-203, :255-261); a tabela é o registro do fato tardio. Basta, exceto autor (item 2 MÉDIA).
6. Regressão aplicarConvenios (competencias.service.ts:~655-692): corpo idêntico ao map original (mesmo indice/vinculos[indice], mesmos retornos antecipados, mesmo erro 422); só mudou a origem de vinculos (parâmetro). Sem mudança de comportamento. Snapshots antigos sem ajustesTardios: entrada.ts comCamposCalculadosPadrao = 0; PATCH não edita; contagem de chaves ajustada (+2).

Sem problemas em: migration/RLS/grants, uso de tx, fronteira SP, contagem por dias, snapshot legado, extração aplicarConvenios, ausência de rastro da coluna antiga, testes independentes de ordem (empresa por teste).
NÃO verificado: nada executado (somente leitura); RLS/migration em Postgres real; comportamento do WITH CHECK em INSERT cruzado; grep de rastro limitado a backend e raiz do worktree (sem node_modules; prisma client gerado não inspecionado); frontend.
