# Contrato front ↔ backend — PR 1

Data: 2026-12-17. Branch: `fix/front-integracao-backend` (worktree `praxis-wt-pr1`, base `51698d8` — merge do PR `feat/front-design-novo` com a develop para conferência local).

Método: o relatório-base (leitura do outro agente, 24 chamadas, mesmo par
front/backend da worktree) foi confirmado item a item; cada divergência de
front corrigida ganhou commit com teste na spec da tela. Nesta sessão eu
conferei por código, linha a linha, tudo que está marcado **eu**; o resto fica
com o veredito do relatório (**relatório**) — nada foi rodado por ninguém
contra HTTP real (o "NÃO verificado" no fim vale para os dois).

Veredito: **OK** bate; **CORRIGIDO** tinha divergência e o commit citado cuida;
**PENDENTE** é fora do front.

## Divergências do relatório e o que virou

| #   | Chamada                                                                                                                  | O que o front fazia                                                                                                                                                    | Correção (commit)                                                                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `GET /folha/competencias/:id/linhas` → `verbas[].origens` ("De onde vem" da F3)                                          | já tolera a ausência (lista vazia, seção não aparece)                                                                                                                  | **PENDENTE (backend)** — o `select` das verbas no `calculo.service.ts` não traz `origens` (o holerite JSON traz). Item do outro agente; front não precisa mexer. Visto por: eu (o tolerar-ausência em `tela-folha-linhas.service.ts`)                                   |
| 2   | Tela Perfil fiscal: `GET /empresas/:id` + `GET /folha/convencoes?empresaClienteId` em `Promise.all`                      | com Folha desligada o `GET /folha/convencoes` dá 403 "Modulo nao contratado" e a tela inteira quebrava                                                                 | CORRIGIDO (`4786083`) — só chama convenções com `temModulo('FOLHA')` e trata falha como lista vazia. Visto por: eu                                                                                                                                                      |
| 3   | `POST /folha/mestres` (gerar mestre, tela A2)                                                                            | descartava o campo `faltando` (`salario`, `banco`, `dependentes`) da resposta 201                                                                                      | CORRIGIDO (`d393d77`) — geração mostra "Falta preencher" com rótulo e dica de cada pendência (design A2); salvar limpa a lista. Visto por: eu                                                                                                                           |
| 4   | `PUT` e `DELETE /ponto/:vinculoId/:dia`                                                                                  | não liam `tardia`; DELETE nem tipava o corpo novo `200 { tardia }`                                                                                                     | CORRIGIDO (`7beb707`) — PUT e DELETE mostram o aviso "Ajuste registrado como tardio em MM/AAAA. A folha fechada não muda; acerte por estorno." Visto por: eu                                                                                                            |
| 5   | `PATCH /admissoes/:id/documentos/:docId/validade`                                                                        | 400/422/409 de validade viravam "Não deu para salvar a validade"                                                                                                       | CORRIGIDO (`fd47d78`) — as 5 frases do backend (`validade invalida`, `validade anterior ao envio`, `validade alem de 20 anos`, `documento sem arquivo`, `admissao cancelada`) entraram no mapa de mensagens. Visto por: eu                                              |
| 6   | `GET /lembretes/sugeridos` → `{ itens, total, ilegiveis }`                                                               | descartava `ilegiveis`                                                                                                                                                 | CORRIGIDO (`d39b80d`, item opcional do relatório) — aviso discreto quando `ilegiveis > 0`. Visto por: eu                                                                                                                                                                |
| 7   | `GET /ponto/:vinculoId/visao-folha`                                                                                      | texto 403 inventado "Só administradores." (a rota é `@Papeis('ADMIN','ANALISTA')`) e comentário dizendo que o 404 era "não consolidou" (é vínculo sem registro no mês) | CORRIGIDO (`efc2372`) — texto removido, comentários corrigidos, spec do service criada. Visto por: eu                                                                                                                                                                   |
| 8   | Rótulos de verba da F3                                                                                                   | `ROTULOS_VERBA` com 22 códigos; faltavam 11 do catálogo do holerite                                                                                                    | CORRIGIDO (`898c4d1`) — `ESTORNO`, `DEC_1A`, `DEC_2A`, `DEC_PROP`, `DEC_INSS`, `DEC_IRRF`, `FER_VENC`, `FER_PROP`, `AVISO_IND`, `AVISO_DESC`, `SALDO_SAL`. Reforço (`ba519c6`): teste trava os 11 pares (código, descrição) contra `holerite-rotulos.ts`. Visto por: eu |
| 9   | `PUT /empresas/:id/perfil-contabil`                                                                                      | guardava o que foi digitado, ignorava o recibo (FAP normalizada com 4 casas, ex. `1.5000`)                                                                             | CORRIGIDO (`e93ac5a`) — PUT repreenche o formulário com o recibo. Visto por: eu                                                                                                                                                                                         |
| 10  | `GET /inicio` → `obrigacoes` (nota "antecipado" por linha)                                                               | usa legenda geral                                                                                                                                                      | Nada a fazer (decisão do dono no enunciado). Visto por: relatório                                                                                                                                                                                                       |
| 11  | `POST /folha/competencias/:id/consolidar` → `consolidacoes[].dados` (snapshot antigo sem os campos de destino das horas) | podia renderizar `NaN:NaN` no cartão                                                                                                                                   | CORRIGIDO (`af64d8b`) — `?? 0` nos 4 campos em `cartaoDaPessoa` (`consolidacao.ts:60-63`). Visto por: eu                                                                                                                                                                |

## Itens "NÃO verificado" do relatório, conferidos nesta sessão

| Item                                                         | Veredito                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) Link "Folha por empresa" leva à competência?             | O backend **não** manda `competenciaId` no painel, então deep-link máximo = `GET /folha/competencias?empresaClienteId=` pré-selecionando a empresa na tela. CORRIGIDO (`3265651`). Visto por: eu                                                                                                                                                                    |
| (b) "Apagar vira Concluir" no 409 do `DELETE /lembretes/:id` | Regra existe no backend: `ConflictException('lembrete veio de uma sugestao: conclua em vez de apagar')` (`lembretes.service.ts:320`, `docs/CONTRATO-LEMBRETES.md:121`, decisão do dono opção A). O front tratava como falha genérica. CORRIGIDO (`2620607`) — diálogo troca "Apagar lembrete" por "Marcar como concluído". Visto por: eu                            |
| (c) `PUT /publico/admissao/dados-folha` (fluxo A1)           | O token vai por **cabeçalho**, não na URL. Corpo do front (`corpoDe` em `salvar-dados-folha.use-case.ts`) tem exatamente os 4 blocos do `DadosFolhaCandidatoDto` (`pis` string ≤ 20; `banco{banco,agencia,conta,tipo}`; `dependentes[]{nome,cpf,nascimento,parentesco}` máx 10; `escolaridade` ≤ 40), com a regra "ausente não mexe, null limpa". OK. Visto por: eu |
| (d) `PATCH /vinculos/:id` (U9, aviso prévio e justa causa)   | O front manda subconjunto aceito pelo `VinculoPatchDto`: `cargo`, `area`, `gestorVinculoId`, `dataDesligamento` (ISO ou `null` = reativar; só o que mudou). Os campos `avisoPrevio*`/`motivoTermino` que o DTO aceita **não têm UI no front** — recurso não implementado, não é divergência de contrato. OK. Visto por: eu                                          |
| (e) Convenções e rescisões (só HTML/rótulo mudaram no PR)    | Rotas batem: front usa `GET/POST /folha/convencoes`, `PUT /folha/convencoes/:id`, `POST /folha/rescisoes/simular`, `POST /folha/rescisoes`; o backend tem todas (`convencoes.controller.ts:29,51,60`; `rescisoes.controller.ts:19,30`). OK. Visto por: eu                                                                                                           |

## Demais chamadas do relatório (veredito OK, visto por: relatório)

Autenticação e ficha pública **não estavam no relatório**; conferi por mim as
rotas: `GET /publico/admissao`, `PUT /publico/admissao/dados`,
`PUT /publico/admissao/dados-folha` e `PUT /publico/admissao/documentos/:tipo`
existem com o token por **cabeçalho** nos quatro (`publico.controller.ts:31-68`,
`CABECALHO_TOKEN`) e o front usa exatamente esses caminhos (`CAMINHO =
'/publico/admissao'`). Os corpos de `dados` e de `documentos/:tipo` eu não
reconferi campo a campo — presumidos iguais (só `dados-folha` foi conferido
inteiro, item (c) acima).

Do relatório (veredito OK por leitura dele):
`POST /ausencias/pedidos/:id/estimativa-reflexo`,
destino de pendência (empresa/vínculo/pessoa por origem), `GET/POST
/folha/competencias`, calcular/fechar/reabrir/adiantamentos, holerite JSON/PDF
(com `origens`), `GET/PUT /folha/mestres/:vinculoId`, `GET
/pessoas/vencendo?dias`, `GET /pessoas/:id/panorama`, `GET
/vinculos/:id/{historico,estabilidade,excecoes,na-data}`, `GET /inicio`
(custo só ADMIN; folha desligada → `folha`/`obrigacoes`/`custo` = `null`),
mensagens de erro mapeadas em `mensagem-servidor.ts` (todas existem no backend
em minúsculas, sem acento), `POST /lembretes/:id/concluir|reabrir`
(idempotentes), `POST /admissoes/:id/documentos/:docId/aprovar|ilegivel`
(rotas existem em `admissoes.controller.ts:122,140` — corpo vazio, conferido
por mim).

O relatório integral está em `/tmp/claude-1000/s/138972070141/scratchpad/relatorio-contrato-front.md`
(sessão local; não versionado). Os pontos "Papel e módulo desligado" dele
(custo ADMIN, gates por `temModulo`) foram respeitados nas correções.

## NÃO verificado (por mim e pelo relatório)

- Nada foi exercitado contra HTTP real: sem e2e (o Playwright do front
  precisaria de app + backend + Postgres de ponta a ponta neste PC leve), sem
  `dev.mjs`, telas não abertas no navegador. O `ng test` roda com mocks da
  camada HTTP — contrato lido, não trafegado.
- O que o relatório marcou como conferido "por leitura" eu reamostridei só
  quando estava nas tabelas acima; o resto (linha "Demais chamadas") segue
  presumido pelo relatório.
- Mutantes: 6 injetados nos trechos que esta branch corrigiu; 5 morreram na
  hora (frase de validade, `?? 0` do consolidacao, 409 do lembrete, soma de
  `ilegiveis`, texto do toast de tardia); 1 (trocar o código curto `DEC_1A`)
  sobrevivia porque o teste de rótulos só checava presença de chave — o teste
  foi reforçado em `ba519c6` e o mutante morreu.
- Build: inicial 521,10 kB na base → 521,52 kB na branch (+0,42 kB); os 2
  avisos de orçamento (500 kB inicial; `tela-configuracoes.scss`) já existiam
  na base. eslint e prettier limpos nos arquivos tocados; `graphify update .`
  rodado.

## Como foram os commits

Um item por commit, cada um com teste na spec afetada (verde no fim de cada
um; os testes novos nasceram do comportamento que faltava, não de screenshot):
tela-perfil-fiscal-empresa 9, tela-folha-pessoa 3, tela-ponto 15,
tela-ponto-pessoa 10, secao-folha-mes.service 2, validade-documento 12,
folha.spec 17, consolidacao 3, repositorio-pendencias-dp.http 3,
sugeridos-dp.service 12, secao-sugeridos-dp 4, pendencias-dp.use-cases 2,
secao-folha-empresas 9, tela-folha-competencias.service 8,
repositorio-ponto.http 4, acoes-ponto 1, tela-lembretes 14.
