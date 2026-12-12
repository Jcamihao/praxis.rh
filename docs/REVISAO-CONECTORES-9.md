# Revisao: conectores item 9 (estabilidade de maternidade)

- Branch: `feat/estabilidade-maternidade` (base `develop`, local, sem push, sem fetch).
- Dev: subagente haiku (execucao). Revisao sonnet e conferencia do agente principal: NAO feitas ainda.
- Modelo que executou: haiku 5.5 (dev). Nenhum outro modelo.

## Commits desta etapa

- `32d0333` feat(pessoas): regra pura da estabilidade de maternidade
- `75139e8` feat(pessoas): excecao de desligamento e repositorio da estabilidade
- `2706ee5` feat(pessoas): desligamento bloqueado em estabilidade e bypass por justa causa
- `3ac16d7` test(pessoas): e2e de estabilidade de maternidade
- Commit de docs: este arquivo, HANDOFF e CONTRATO-PESSOAS (ver `git log`).

## Verde (com data)

Data: 2026-12-10.

- Unit, 28 specs de `src/pessoas`, `src/ferias` e `src/auditoria`: verdes em UTC, America/Sao_Paulo e Asia/Tokyo (28/28 em cada fuso). Esta rodada foi antes dos ajustes de lint e tipo em 3 specs (`estabilidade.repositorio.spec.ts`, `vinculos-estabilidade.service.spec.ts`, `vinculos.service.spec.ts`). Esses 3 precisam de nova rodada nos 3 fusos (ver NAO verificado).
- E2E novo `test/estabilidade-maternidade.e2e-spec.ts`: 23/23 na versao final (TZ America/Sao_Paulo). Repeticao: 15/15 na versao anterior (22 testes); na versao final, 2/15 concluidas antes do portao de carga parar a rodada.
- Regressao e2e (verde, versao final do codigo de producao): grants 53/53, vinculos-alteracao 29/29, pessoas 10/10, pessoas-cadastro 27/27, ferias 35/35, pedidos-ausencia 24/24, auditoria 9/9, documentos-validade 41/41.
- RLS serial (verde): pessoas-vinculos-rls 18/18, pessoas-rls 12/12, ferias-rls 10/10, pedidos-ausencia-rls 11/11, auditoria-rls 4/4.
- Lint (eslint nos arquivos tocados): limpo. Prettier: aplicado nos arquivos tocados.
- `nest build`: exit 0.
- `prisma validate`: valido. `prisma migrate deploy` do zero no Postgres descartavel: aplicou todas, incluindo `20261215170000_desligamento_excecao`.
- `prisma migrate diff` (banco com todas as migrations x schema): nenhuma diferenca na tabela nova. Drift antigo herdado, nao tocado: constraints renomeadas e removidas em `AdiantamentoFolha`, `FolhaLinha`, `FolhaVerba`, `EventoDecimoTerceiro` e `RescisaoCalculo`; indices `LembretePonto_escritorioId_dia_idx` e `Vinculo_escritorioId_gestorVinculoId_idx`.
- `tsc --noEmit`: 165 erros no total, igual ao numero registrado na develop no HANDOFF. Nenhum erro novo nos arquivos tocados, exceto 1 que ja existia na linha `const tx: Tx = {` de `vinculos.service.spec.ts` (linha nao alterada por esta etapa; o erro e de tipagem do mock antigo). Nao corrigido (fora do escopo).

## Mutantes (um por vez, so o spec afetado, arquivo restaurado a partir do conteudo guardado)

| id | mutante | resultado | quem matou |
|---|---|---|---|
| M01 | fim+5m+1 dentro da janela | morto | pure, svc |
| M02 | inicio exclusivo | morto | pure, svc |
| M03 | somarMeses sem clamp (ferias/regras.ts) | morto | pure, ferias |
| M04 | licenca cancelada conta | morto | pure |
| M05 | licenca pedida (pendente) conta | morto | pure |
| M06 | bypass sem checar justaCausa | morto | svc |
| M07 | bypass sem checar motivo | morto | svc |
| M08 | excecao gravada fora da transacao | morto (apos teste novo) | e2e |
| M09 | motivo gravado sem cifrar | morto | repo, e2e |
| M10 | sem lock do vinculo | morto (apos teste de concorrencia reescrito) | e2e |
| M11 | limpar dataDesligamento bloqueado em janela | morto | svc, e2e |
| M12 | bloquear quando so o cargo muda | morto | svc |
| M13 | auditoria generica (ALTEROU) no lugar de EXCECAO | morto | svc |
| M14 | motivo no log de auditoria | morto | svc |
| M15 | escritorioId ausente no where das licencas | morto | repo |
| M16 | mesma data reavaliada | morto | svc |
| M17 | motivo devolvido cifrado na lista | morto | repo |
| M18 | motivo maximo 499 | morto | pure, svc |
| M19 | 422 sem estabilidadeAte | morto | svc, e2e |
| M20 | recibo sem excecao | morto | svc, e2e |
| M21 | janelas sem filtro de maternidade e situacao | morto | pure |
| M22 | GRANT UPDATE indevido em DesligamentoExcecao (aplicado no banco de teste, depois revogado) | morto | e2e |

- Mortos: 22 de 22 (mais M22 no banco).
- Sobreviventes iniciais, corrigidos com teste novo: M08 (o teste de falha no INSERT da excecao nao pegava a versao com transacao separada; novo teste: falha injetada na auditoria EXCECAO) e M10 (o teste de concorrencia nao forcava sobreposicao; reescrito segurando o lock do vinculo em outra conexao). M10 matou 2/2 na versao final.
- Equivalentes: nenhum identificado.

## NAO verificado

- Repeticao do e2e final: 2 de 15 concluidas (23/23 cada). As 13 restantes nao rodaram: o portao de carga (load acima de 3, outros agentes na maquina) mandou parar. Rodar de novo quando a carga baixar.
- Unit dos 3 specs ajustados em lint (`estabilidade.repositorio.spec.ts`, `vinculos-estabilidade.service.spec.ts` e `vinculos.service.spec.ts`) nos 3 fusos depois dos ajustes: nao rodado de novo.
- E2E em UTC e Asia/Tokyo: so rodado com TZ=America/Sao_Paulo.
- Revisao sonnet e conferencia independente do agente principal: pendentes.
- Lint do projeto inteiro: rodado so nos arquivos tocados.
- `graphify update .`: nao rodado (pedido do brief).
- Banco de migracao do zero com shadow DB: o diff foi contra o banco ja migrado do zero (nao shadow).
- Revisao legal da janela: a validar com contador ou juridico (decisao D2).
- Remoto (origin): nao verificado (sem fetch). Nada enviado.

## Desvios do brief

1. Tipo da licenca: o brief dizia `tipo = MATERNIDADE`. No modelo real, maternidade e `tipo = LICENCA` com `especie = MATERNIDADE`. Usado o real.
2. "Pendente" = situacao `PEDIDA` (ausencia pedida, origem PEDIDO). Nao conta. `PREVISTA` e `REGISTRADA` contam (`SITUACOES_QUE_OCUPAM`).
3. Corpo do 422 segue o padrao de `politica-senha.ts` (objeto com `statusCode`, `message` e um campo extra): `estabilidadeAte`.
4. Motivo so e validado quando a data cai na janela. Fora da janela, motivo invalido e ignorado.
5. Repetir a mesma data ja gravada nao reavalia a janela (regra "primeira vez ou mudando a data").
6. Leituras de estabilidade e excecoes: mesma visibilidade do PATCH (sem `@Papeis`). Motivo decifrado para ADMIN e ANALISTA.
7. Red do modulo puro: a spec e a implementacao foram escritas antes da primeira execucao do modulo puro. O vermelho foi observado nos specs de repositorio, leitura e servico (modulos ausentes e asserts falhando), nao no modulo puro.

## Decisoes para o dono

- D2 (estabilidade): a regra legal e a janela (inicio na confirmacao da gravidez ou fim + 5 meses) precisam de contador ou juridico.
- Quem le o motivo da excecao: hoje ADMIN e ANALISTA (igual a quem desliga). Confirmar.
- Corrida licenca nova x desligamento concorrente: aceita nesta versao (documentada no CONTRATO-PESSOAS, secao 7).

## Rodada 2 (2026-12-10): correcao da revisao sonnet

- Reprovacao: B1 bloqueia. `Ausencia.especie` e cifrada (migration `20261213110000_ausencia_especie_cifrada`). O repositorio comparava texto puro com `MATERNIDADE`: em producao a regra nunca acionava.
- Por que os testes nao pegaram: (1) o spec do repositorio usava cripto fake e mock que devolvia especie em claro; (2) o e2e criava a licenca direto com `tx.ausencia.create` e especie em claro, nunca pela API, entao nunca passou pela cifra; (3) nenhum teste lia a linha do banco como cifrada.
- Correcao: SQL filtra `tipo = LICENCA`, `situacao` em PREVISTA e REGISTRADA e especie preenchida; especie decifrada com `aadDaEspecie` (mesmo helper de ferias/competencias, sem cifra nova); filtro MATERNIDADE no app; falha de decifragem = erro.
- A1: e2e cria licencas pela API (POST /ausencias, pedidos, recusar, cancelar, registrar); prova no banco (owner) que especie nao e texto puro; casos PEDIDA, RECUSADA, CANCELADA e AUXILIO_DOENCA nao acionam; PREVISTA e REGISTRADA acionam. Spec do repositorio com `cifrarEspecie` real; ciphertext corrompido e AAD de outra linha = erro.
- M1: `GET /vinculos/:id/excecoes` tolerante a linha ilegivel (motivo null, ilegivel true, log sem dado pessoal). Unit e e2e (ciphertext corrompido via owner).
- M2: `@Papeis('ADMIN','ANALISTA')` explicito em PATCH, GET estabilidade e GET excecoes (teste com Reflect.getMetadata). LEU em GET excecoes (fail-closed, `Vinculo:<id>`). GET estabilidade sem LEU: ressalva LGPD no contrato, decisao do dono.
- Commit: `6df5c64` reune as tres frentes. Um `git add` anterior deixou tudo staged e o commit saiu unico. Nao reescrito (amend e reset proibidos). Merge `develop` 88891fd em `3df3d32`, sem conflito (HANDOFF entrou automatico).

### Verde (2026-12-10, conferido pelo agente principal)
- Unit nos 3 fusos (UTC, America/Sao_Paulo, Asia/Tokyo): estabilidade-maternidade 25, repositorio 13, vinculos-estabilidade 22, leitura 10, vinculos-papeis 3, vinculos.service 32, dto 20, auditoria 6. Tudo verde.
- E2E novo: 29/29; repeticao 15/15 (3 lotes de 5, pausa 5 s).
- Regressao e2e pos-merge: vinculos-alteracao 29, pessoas 10, ferias 35, pedidos-ausencia 24, auditoria 9, grants 53. RLS serial (rls + pessoas-vinculos-rls) 31.
- eslint e prettier nos arquivos tocados: limpos. `nest build`: ok. tsc: 51 erros no projeto, nenhum nos arquivos tocados (um pre-existente em `vinculos.service.spec.ts` linha 23, fora do escopo).

### Mutantes (um por vez, arquivo restaurado)
- RECUSADA contando: morto (1 falha).
- Sem decifrar (comparacao direta): morto (4).
- Decifragem falha tratada como sem janela: morto (2).
- Motivo ilegivel derruba a lista: morto (1).
- Sem LEU em /excecoes: morto (2).
- Sem @Papeis no PATCH: morto (1).
- Sem filtro MATERNIDADE no app: morto (1).
- Sem filtro de especie no SQL (`especie not null`): morto (1).
- Sobreviventes: nenhum. Equivalentes: nenhum declarado.
- Mutantes so em nivel unitario. Nao rodei mutante no e2e.

### NAO verificado
- Revisao sonnet nova: pendente (o coordenador decide).
- Remoto: nao verificado (sem fetch). Nada enviado.
- `graphify update .`: nao rodado (pedido do coordenador).
- Suite completa do backend: nao rodada (so afetados e regressao listada).
- Banco de teste: container descartavel na porta 5585, criado e derrubado nesta rodada.

## Rodada 3 (2026-12-10): ajustes da revisao sonnet (aprovado com ressalvas)

- Revisao sonnet rodada 2: aprovado com ressalvas, sem BLOQUEIA. Pedidos baratos feitos.
- E2E: especie corrompida (ciphertext trocado via owner) = PATCH de desligamento 500, nada gravado: `dataDesligamento` null, zero `DesligamentoExcecao`, zero `VinculoAlteracao`, zero `ALTEROU`.
- E2E: LEU em `/excecoes` com asserção de igualdade (1 por abertura).
- PEDIDA e CANCELADA via API ja cobertas: `licenca pedida (pendente) nao bloqueia` e `licenca cancelada libera o desligamento`.
- Contrato secao 7 e handoff: risco de dados legados (migration sem backfill; SELECT de verificacao; prefixo `v1.`) e GET estabilidade sem LEU como decisao pendente do dono.
- Verde (2026-12-10): e2e novo 30/30 e 5/5 repeticoes; unit dos 8 specs nos 3 fusos; eslint e prettier limpos; tsc sem erro nos arquivos tocados. Contêiner `praxis-est9-5585` derrubado e porta 5585 conferida com `ss -ltn`.
- NAO verificado: revisao sonnet final; suite completa do backend; mutantes no e2e.
