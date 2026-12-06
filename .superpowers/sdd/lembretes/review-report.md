# Revisao dos Lembretes (backend)

Revisor: Sonnet 5.5. Branch feat/lembretes, sem push nem merge.

## Achados (diff contra o contrato)
Conforme o contrato, sem desvio funcional: rotas, DTO, erros em portugues sem ecoar valor, 404 generico (id inexistente, outro escritorio, admissaoId alheia), 403 de apagar so ADMIN ou criador (depois de achar no escritorio), concluir e reabrir idempotentes (so auditam quando mudam), datas civis de Sao Paulo (reuso de painel.ts), titulo cifrado com AAD Lembrete|titulo|id|escritorioId, auditoria sem titulo, RLS ENABLE+FORCE com policy USING e WITH CHECK, grants minimos (SELECT, INSERT, DELETE e UPDATE so em titulo, venceEm, concluidoEm, concluidoPorId), FKs compostas, no-store em todas as rotas, CSRF coberto pelo guard global (testado no e2e).

Achados reais: apenas lacunas de teste (5 mutantes sobreviventes, ver abaixo). Codigo de producao nao precisou de correcao.

Clean Architecture / SOLID, observacoes sem mudanca (nao inflar):
- Service com ~370 linhas junta regra, cifra e auditoria; segue o padrao dos outros services do repo. Regras puras ja estao separadas em regras.ts e campos.ts.
- lembretes importa faixaComecaAte e diasAteInicio de admissoes/painel.ts (acoplamento entre modulos para reaproveitar regra de calendario). Aceitavel; se Ferias/Ponto precisarem do mesmo calendario, mover para src/comum/datas.ts. Nao movi: tocaria o modulo de admissoes fora do escopo.
- GET /lembretes/resumo antes de :id e inocuo hoje (nao ha GET :id).

## Correcoes (commits na feat/lembretes)
- 46bab60 test(lembretes): testes que matam mutantes sobreviventes (AAD canonico, fuso SP no estaAtrasado e no resumo, mensagem de titulo sem eco, titulo fora de console/stdout/stderr).
- Commit seguinte: docs/MUTANTES-LEMBRETES.md e este relatorio.

## Mutantes
Detalhe em docs/MUTANTES-LEMBRETES.md. 14 mutantes: 8 mortos de primeira, 5 sobreviveram (AAD trocado, eco do titulo no erro, UTC no atrasado, UTC no resumo, titulo em log) e foram mortos com teste novo, 1 equivalente (resumo depois de :id).

## Numeros reais (Postgres 16 em container proprio, porta 5437, migrate deploy ok)
- build: ok. lint: 0 erros. format:check: ok. scan:segredos: ok (465 arquivos).
- unitarios src/lembretes: 3 suites, 47 testes verdes (regras 15, dto 9, service 23).
- e2e lembretes: 20 verdes. lembretes-rls (serial): 9. grants: 32.
- e2e admissoes: 3 suites, 47. admissoes-rls: 17. modulos: 21. modulos-rls: 16.

## NAO verificado
- Suite completa de unitarios e e2e do repo (so lembretes, admissoes, modulos e grants).
- Carga: teto de 200 itens sem paginacao e sem teste de volume.
- Fluxo com front real (item so backend).
- Concorrencia de dois concluir simultaneos (logica por updateMany com where concluidoEm null; nao testei corrida).
- Os arquivos untracked CONTRATO-PESSOAS/FERIAS/PONTO nao foram tocados.
