# Revisão do item 14: alteração contratual como evento

Data: 2026-12-09. Branch `feat/vinculo-alteracao` (base `develop` a898f00). Executado por claude-haiku-5-5 (dev). Conferência independente do agente principal: **pendente**.

## O que foi feito
- Tabela `VinculoAlteracao` (migration `20261214110000_vinculo_alteracao`), com RLS, FKs compostas, CHECK e grants só SELECT e INSERT.
- `src/comum/vigencia.ts`: `valorNaData`, função pura e genérica.
- `src/pessoas/vinculo-alteracao-regras.ts`: campos realmente alterados e checagens de vigência.
- PATCH `/vinculos/:id`: eventos na mesma transação, lock, vigência, recibo com `alteracoes`.
- `GET /vinculos/:id/historico` e `GET /vinculos/:id/na-data`.
- Contrato em `docs/CONTRATO-PESSOAS.md`, seção 5.

## Desvios
- O brief dizia "sob o lock que o service já usa". **Não havia lock no PATCH.** Adicionei `SELECT ... FOR NO KEY UPDATE`.
- `criadoEm` da tabela é `TIMESTAMPTZ(6)`, como pedido. O repo usa `TIMESTAMP(3)`. A precisão extra ajuda no desempate.
- `GET` foi para um serviço novo, `vinculo-historico.service.ts`. Os métodos de leitura ficaram em `vinculos-leitura.service.ts`, como pedido. Isso evita mudar a construção do `VinculosService`.
- A ordem TDD foi quebrada no service. Os specs da regra pura e de `valorNaData` foram escritos antes, e viram vermelhos. Os specs do service e da leitura foram escritos depois do código. Declaro isso aqui.
- O brief pedia "lock" e "GET do vínculo hoje". Não existia GET de vínculo. A visibilidade usada é a do PATCH: módulo PESSOAS e escritório.

## Testes (2026-12-09)
Unitários (UTC, America/Sao_Paulo, Asia/Tokyo):
- `vigencia.spec.ts`: 7 testes, verdes nos 3 fusos.
- `vinculo-alteracao-regras.spec.ts`: 12 testes, verdes nos 3 fusos.
- `vinculos-alteracoes-leitura.spec.ts`: 10 testes, verdes nos 3 fusos.
- `vinculos.service.spec.ts`: 26 testes, verdes nos 3 fusos. Inclui 12 testes novos de evento, recibo, lock, vigência e falha no INSERT.
- `vinculos-leitura.service.spec.ts`: 5 testes, verdes nos 3 fusos.
- `regras.spec.ts` e `datas.spec.ts`: verdes nos 3 fusos.
- Outros specs de `src/pessoas` (UTC): dto 10, gestor-regras 5, painel-pessoas 10, painel-regras 13, pessoas-cadastro 12, pessoas.service 33, validacao 17. Todos verdes.

E2E (Postgres descartável, porta 5520, `--memory 384m --cpus 0.5`, migrations aplicadas do zero):
- `vinculos-alteracao.e2e-spec.ts`: 23 de 23 verdes. Repetido 15 vezes em lotes de 5: 15 de 15 verdes, 0 falhas.
- `grants.e2e-spec.ts`: 42 de 42 (3 asserções novas de `VinculoAlteracao`).
- `pessoas.e2e-spec.ts`: 10 de 10.
- `pessoas-vinculos-rls.e2e-spec.ts` (config serial): 18 de 18.
- `prisma migrate diff` contra o banco: sem diferença nas tabelas novas. Ficou só drift antigo (índices `Vinculo_escritorioId_gestorVinculoId_idx` e `LembretePonto_escritorioId_dia_idx`), já anotado no handoff.

Lint e build: eslint limpo nos arquivos alterados, prettier aplicado, `tsc -p tsconfig.build.json` limpo.

## Mutantes (um por vez, arquivo original restaurado depois; restauração conferida)
Unitários (21 mutantes reais):

| id | mutante | resultado |
|---|---|---|
| M01 | `>` vira `>=` no filtro de vigência futura | morto |
| M02 | pega a alteração mais recente | morto |
| M03 | desempate por `criadoEm` removido | morto |
| M04 | devolve `valorNovo` em vez de `valorAnterior` | morto |
| M05 | evento mesmo sem mudança de valor | morto |
| M06 | vigência igual a hoje recusada | morto |
| M07 | sem checagem de vigência futura | morto |
| M08 | sem checagem de vigência anterior à admissão | morto |
| M09 | sem checagem de vigência anterior à última (422) | morto |
| M10 | vigência igual à última recusada | morto |
| M11 | lock removido | morto |
| M12 | falha no INSERT do evento engolida | morto |
| M13 | `valorAnterior` gravado igual ao novo | morto |
| M14 | checagem de vigência não roda | morto |
| M15 | recibo sem as alterações | morto |
| M16 | historico sem filtro de escritório | morto |
| M17 | ordenação do histórico invertida | morto |
| M18 | na-data antes da admissão aceita | morto |
| M19 | data igual à admissão recusada | morto |
| M21 | cargo na data ignora o histórico | morto |
| M23 | `criadoEm` fixo (desempate quebrado) | morto, depois de acrescentar teste de `criadoEm` |

Controle: M20 (âncora, sem mudança), não é mutante.

E2E e banco:
- M22 (na-data sem validar calendário): **morto** pelo e2e.
- M12 no e2e (INSERT engolido): **sobreviveu no e2e**. Motivo: o Postgres aborta a transação quando o INSERT falha, então as gravações seguintes falham e o UPDATE é desfeito. A atomicidade real é garantida pelo banco. O teste unitário (M12) mata o mutante.
- D1 GRANT UPDATE indevido: **morto** (e2e e grants).
- D2 policy trocada por permissiva: **morto** (3 testes de e2e).
- D3 FK composta do vínculo removida: **morto** (e2e).
- D4 CHECK de `campo` removido: **morto** (teste novo no e2e, depois do primeiro achado).

Equivalente, não executado: trocar `[...futuras].sort` por `futuras.sort`. `futuras` é um array novo, então a lista original não muda. O teste "nao altera a lista recebida" continua verde.

Resumo: 27 mutantes reais, 26 mortos, 1 sobrevivente no e2e que é morto pelo unitário, 1 equivalente.

## NÃO verificado
- Conferência independente do agente principal (diff e testes): pendente.
- Suíte completa do backend: não rodada. Rodados só os arquivos afetados e os e2e de pessoas, grants e RLS de vínculo.
- E2E em outros fusos: não rodado. Os testes de data do e2e usam datas fixas; a lógica de fuso está coberta nos unitários.
- Concorrência: só dois PATCH simultâneos. Não testei três ou mais.
- Banco com dados reais: testado só em banco novo. Não há backfill.
- Frontend: não ajustado. O recibo ganhou o campo `alteracoes`, que é aditivo.
- Jornada da empresa: fora deste item.
- Sem `graphify query`/`explain` de validação; só `graphify update .`.
