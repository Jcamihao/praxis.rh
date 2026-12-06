# Revisao dos pedidos de ausencia, saldos e resumo (backend)

Revisor: Sonnet 5.5 (retomada de um revisor anterior que morreu no meio). Branch feat/pedidos-ausencia, sem push nem merge. Contrato: docs/CONTRATO-PEDIDOS-AUSENCIA.md.

## Achados (diff contra o contrato)
Conforme o contrato, sem desvio funcional: rotas e DTO, erros em portugues sem ecoar valor, 404 generico (id ou vinculo de outro escritorio), 409 para sobreposicao na aprovacao, decisao oposta, desfazer depois do inicio e ausencia cancelada, motivoRecusa cifrado com AAD Ausencia|motivoRecusa|id|escritorioId, auditoria na mesma transacao (acoes CRIOU, APROVOU, CANCELOU, ALTEROU, LEU) sem observacao nem motivo, RLS ENABLE+FORCE, grants de UPDATE so nas colunas do contrato (origem fora desde 0eb5136), FK composta do decididoPorId, CHECKs de situacao, origem, decisao e pedido, no-store em todas as rotas, CSRF pelo guard global (coberto no e2e), lock FOR UPDATE do vinculo com releitura da linha, calendario sem RECUSADA e CANCELADA, janela limitada a 92 dias, saldos em lote (2 consultas). Nao existe GET /ausencias/:id, entao a ordem das rotas fixas nao colide.

Achados reais: so lacunas de teste (15 mutantes de codigo e 1 de banco sobreviveram). Codigo de producao nao precisou de correcao nesta retomada.

Observacoes sem mudanca (nao inflar):
- Decisao do dono, nao alterada: saldo soma periodos nao completos que ja tenham ferias marcadas (registrada em docs/MUTANTES-PEDIDOS-AUSENCIA.md).
- `cancelar` (rota antiga) funciona em pedido PEDIDA ou RECUSADA e leva a CANCELADA. O contrato nao diz; parece util (retirar o pedido). Sinalizar ao dono.
- Risco presumido, nao testado: `saldoFerias` lanca 400 se existir FERIAS ocupando antes de 12 meses de vinculo. Se a data de admissao puder ser editada depois, `GET /ausencias/saldos` falharia para o escritorio inteiro. Nao verifiquei se a admissao e editavel.
- ausencia-base.ts junta travas, leitura e cifra; segue o padrao do repo e tirou duplicacao do AusenciasService. PedidosAusenciaService (~340 linhas) mistura regra, cifra e auditoria como os demais services. Nao mexi.

## Correcoes (commits na feat/pedidos-ausencia)
Ja existiam (revisor anterior): 0eb5136 (tira UPDATE de origem do grant, com migration e teste) e 82ee66f (teste de corrida).
Desta retomada, todos testes ou docs:
- 4d5e236 escritorio no where de listar e calendario; AAD e sigilo do motivo da recusa.
- 22c50ef regra de ferias revalidada na aprovacao; limite do dia no desfazer.
- efa586e saldos em lote, fuso de SP no resumo e nos saldos, no-store das escritas, CHECK de origem.
- da96219 observacao do pedido fora de log, erro e auditoria.
- a9b2b45 lint limpo (3 erros de tipo em testes do dev).
- 09eb29c docs/MUTANTES-PEDIDOS-AUSENCIA.md.

## Mutantes
Detalhe em docs/MUTANTES-PEDIDOS-AUSENCIA.md: 43 de codigo (1 equivalente) e 10 de banco. Todos os sobreviventes receberam teste e foram re-rodados: morrem. Corrida aprovar x recusar, dois aprovar e aprovar x ausencia direta: sem FOR UPDATE e sem a guarda de situacao, 3 de 3 testes de corrida caem.

## Numeros reais (Postgres 16 em container proprio, porta 5437, migrate deploy ok)
- build: ok. lint: 0 erros. format:check: ok. scan:segredos: ok (557 arquivos versionados).
- unitarios: suite inteira 77 suites, 888 testes verdes; pasta src/ferias 7 suites, 98 testes (antes da ultima refatoracao de tipos dos specs: re-rodados resumo 9/9 e pedidos 24/24).
- e2e do item: pedidos-ausencia 24, pedidos-ausencia-corrida 3, pedidos-ausencia-rls (serial) 11.
- e2e relacionados: ferias 32, ferias-rls 10, ferias-corrida 2, grants 37, modulos 21, modulos-rls 16, admissoes 18, admissoes-rls 17.
- e2e que o dev nao rodou: admissoes-busca 21, admissoes-indicadores 8, conferencia 20, exportacao 25, armazenamento 13, auditoria 9, sessao 24, empresas 17, auth 23, boot 2, publico 36. Todos verdes, um por vez.

## NAO verificado
- e2e serial restante (auditoria-rls, sessao-rls, empresas-rls, pessoas-rls, ponto-rls, publico-rls, exportacao-falha, exportacao-trava, armazenamento-rls, armazenamento-minio): nao rodados. Os e2e de pessoas, ponto, lembretes e fluxo-r0/r1 tambem nao.
- Frontend real contra o backend: item so backend, nada integrado.
- Carga: teto de 200 itens sem paginacao e sem teste de volume; saldos le todos os vinculos do escritorio em memoria.
- Auditoria "na mesma transacao" conferida so por leitura do codigo (nao mutante).
- Arquivos untracked docs/CONTRATO-FRONT-ALINHAMENTO.md, docs/CONTRATO-PAINEL-INICIO.md e frontend/design/ref-dashboard/ nao foram tocados.
