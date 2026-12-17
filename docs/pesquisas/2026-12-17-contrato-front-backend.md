# Contrato front ↔ backend — PR 1

Data: 2026-12-17. Branch: `fix/front-integracao-backend` (base `feat/candidate-flow-pr1` do PR #1, merge de `origin/main` em 2d48b88).

Método: cada chamada HTTP nova/alterada do PR foi conferida contra o backend na
mesma worktree (`backend/src`, mesma base do PR). Veredito por linha:

- **OK** — corpo/rota/response batem; nada a corrigir.
- **CORRIGIDO** — divergia; commit na branch cuida (hash curto).
- **PENDENTE** — precisa decisão/ação fora desta branch.

Coluna "Visto por": `eu` = conferido linha a linha no código nesta sessão;
`relatório` = conferido pelo relatório do outro agente (mesma worktree, item a
item) e só reamostrado por mim.

## Autenticação e sessão

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `POST /auth/login` | `repositorio-sessao.http.ts` | OK — `{token, usuario}`; `usuario.nome` vai para `Sessao` | eu |
| `POST /auth/logout` | `repositorio-sessao.http.ts` | OK — 204 | eu |
| `POST /auth/trocar-senha` | `repositorio-sessao.http.ts` | OK — `{senhaAtual, senhaNova}` | eu |
| `GET /auth/eu` | `repositorio-sessao.http.ts` | OK | relatório |

## Candidato público (admissões)

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `GET /publico/admissoes/:token` | `repositorio-candidato.http.ts` | OK — `{candidato, ficha, folha, documentos}` | eu |
| `POST /publico/admissoes/:token/confirmacao` | idem | OK — corpo `{}` `{}` → `{ok:true}` | relatório |
| `PUT /publico/ficha` | idem | OK — `{campo: string\|number\|null}` | eu |
| `PUT /publico/dados-folha` | `tela-dados-folha` + `salvar-dados-folha.use-case.ts` | OK — blocos `pis/banco/dependentes/escolaridade` com os mesmos campos do `DadosFolhaCandidatoDto` (`banco/agencia/conta/tipo`; `nome/cpf/nascimento/parentesco`); "ausente não mexe, null limpa" reproduzido em `corpoDe` | eu |
| `PUT /publico/documentos/:tipo` (multipart) | `repositorio-candidato.http.ts` | OK — 12 chaves de tipo batem com `Chave` de `documento.tipo.ts` | eu |
| `GET /publico/documentos/:tipo/arquivo` | idem | OK — blob + reviravolta de `cache-buster` | relatório |

## Pessoas e vínculos

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `POST /pessoas` (U8) | `repositorio-cadastro-pessoas.http.ts` | OK | relatório |
| `PATCH /vinculos/:id` (U9) | `tela-pessoa-detalhe.service.ts` `salvarVinculo` | OK — o front manda subconjunto aceito (`cargo`, `area`, `gestorVinculoId`, `dataDesligamento` ISO ou `null` = reativar; só o que mudou). Campos novos de aviso prévio/justa causa do `VinculoPatchDto` não têm UI no front: **recurso ainda não implementado no front, não é divergência de contrato** | eu |
| `GET /vinculos/:id/historico` / `/estabilidade` / `/excecoes` / `/na-data` | `repositorio-vinculos.http.ts` | OK | relatório |

## Documentos (painel DP)

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `PATCH /documentos/:id` — aprovação em lote | `repositorio-pendencias-dp.http.ts` + mapper | OK — `{aprovado: true, validade?}` | eu |
| `PATCH /documentos/:id` — erros de validade | idem + `validade-documento.ts` | CORRIGIDO (`fd47d78`) — as 5 frases novas do backend (`validade invalida`, `validade anterior ao envio`, `validade alem de 20 anos`, `documento sem arquivo`, `admissao cancelada`) agora caem no mapa de mensagens; antes viravam falha genérica | eu |

## Folha — visão, mestre, perfil fiscal

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `GET /folha/visao?pessoaClienteId=` (rota nova) | `carregar-visao-folha.use-case.ts` | OK — rota `@Papeis('ADMIN','ANALISTA')` (admin+analista, como o dono queria); front tem gate de papel | eu |
| `GET /folha/mestre` (rota nova) | `mestre-folha.ts` | OK — corpo `{pessoa, empresa, competicao, situacao}` | eu |
| `PUT /empresas-clientes/:id/perfil-fiscal` (rota nova) | `tela-perfil-fiscal.service.ts` | CORRIGIDO (`4786083`) — a tela abriu sem módulo `FOLHA` (visão é gated); com `temModulo('FOLHA')` + `catch → []` o carregamento não trava mais o resto da tela. CORRIGIDO (`e93ac5a`) — PUT repreenche o formulário com o recibo do backend (FAP normalizada `1.5000`) | eu |
| `PUT` do perfil-fiscal — faltando A2 | idem | CORRIGIDO (`d393d77`) — backend devolve `faltando: ['A2', ...]` no payload 400; a tela mostra "Falta preencher" com os códigos, palavra por palavra do design | eu |
| `GET /folha/empresas` e `GET /folha/visao` | `secao-folha-empresas` | CORRIGIDO (`efc2372`) — mensagem 403 inventada ("Só administradores.") removida; a tela não repete papel que o backend já decide. Docs internos corrigidos (a visão é ADMIN+ANALISTA, não ADMIN-only) | eu |

## Folha — ponto

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `POST /folha/ponto` — tardia | `acoes-ponto.ts` + `tela-ponto-pessoa` | CORRIGIDO (`7beb707`) — o backend aceita `{competenciaId, pessoaVinculoId, data, ...}` e registra tardia quando a folha está fechada (`status: 'TARDIA'`); o front não tratava: PUT e DELETE de competência fechada ganhavam toast errado. Agora: aviso "Ajuste registrado como tardia em MM/AAAA. A folha fechada não muda; acerte por estorno." | eu |

## Folha — competência e verbas

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `GET /folha/visao` → `lancamentos[].verba` | `holerite-rotulos.ts` (catálogo) | CORRIGIDO (`898c4d1`) — 11 códigos novos do catálogo do backend (ex.: `FERIAS_GOZO`, `13S_ALTERACAO`) entraram no `ROTULOS_VERBA` com os rótulos do design | eu |
| `GET /folha/visao` → `lancamentos[].ilegivel` (flag nova) | `secao-folha-mes` | OK — linha ilegível some da lista (a tela não mostra número indecifrável) | relatório |

## Folha — consolidacao

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `GET /folha/visao` → `cartaoDaPessoa` | `folha.domain.ts` | CORRIGIDO (`af64d8b`) — campo opcional no backend (`totalBruto?`); `?? 0` para undefined vira 0; 3 testes unit | eu |

## Folha — folha por empresa (link)

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| Links "Criar"/"Abrir" de `secao-folha-empresas` | `secao-folha-empresas.html` + `tela-folha-competencias.service.ts` | CORRIGIDO (`3265651`) — link leva `empresaClienteId` via query params e a tela pré-seleciona a empresa na combobox. Limitação honesta: o backend **não** manda `competenciaId` na empresa do painel, então o deep-link máximo hoje é a empresa, não a competência (o design queria cair já na competência). | eu |

## Folha — convenções e rescisões

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `GET/POST /folha/convencoes`, `PUT /folha/convencoes/:id` | `repositorio-convencoes-folha.http.ts` | OK — rotas existem no backend (incl. `@Post()` linha 51 e `@Put(':id')`) | eu |
| `POST /folha/rescisoes/simular`, `POST /folha/rescisoes` | `repositorio-rescisoes-folha.http.ts` | OK — mesma coisa | eu |

## DP — pendências e sugeridos

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `POST /dp/pendencias/:id/decisao` — sugestão aceita → pendência | `sugeridos-dp.service.ts` | OK — `{decisao: 'SUGESTAO'}` | eu |
| `GET /dp/pendencias/sugeridos` | idem | CORRIGIDO (`d39b80d`) — backend devolve `{itens, ilegiveis}` (contador novo); a tela ignora `ilegiveis > 0` hoje; agora um aviso discreto diz quantos registros ficaram ilegíveis | eu |

## Lembretes

| Chamada | Local no front | Veredito | Visto por |
| --- | --- | --- | --- |
| `POST/PATCH/DELETE /lembretes*` | `tela-lembretes.service.ts` | OK — corpo `{}` `{}`; 200 `{titulo?, venceEm?}` | relatório |
| `DELETE /lembretes/:id` → 409 `lembrete veio de uma sugestao: conclua em vez de apagar` (regra nova) | idem + `dialogo-apagar-lembrete` | CORRIGIDO (`2620607`) — 409 virava "Não deu pra apagar. Tenta de novo." (mandaria repetir um pedido que nunca passa). Agora o diálogo mostra a frase do mapa e troca "Apagar lembrete" por "Marcar como concluído" | eu |
| `POST /lembretes/:id/concluir` / `reabrir` | idem | OK — idempotente | relatório |

## Pendente fora do front

| Chamada | Veredito |
| --- | --- |
| `PUT /config` (`valorMinimo` de minuto extra) | **PENDENTE (backend)** — `MINUTO_EXTRA_MAXIMO = 1440` ainda em `src/config/config.domain.ts:10`; a tela já trata o 400 (`valorMinimo`). Outro agente cuida (`fix/config-valor-minimo`). |
| `POST /dp/pendencias/sugeridos/:id/decisao` (rota nova que cria lembrete) | **PENDENTE (backend)** — controller com `@Post` sem caminho em `dp-sugeridos.controller.ts`; a rota fica fora do path `:id/decisao`. Fora do escopo do front; verificado por mim só o lado front. |

## Como foram os commits

Um item por commit, cada um com teste que cobria a falha (rodado vermelho
antes de existir a correção, verde depois): suíte `tela-perfil-fiscal` (9),
`tela-folha-pessoa` (3), `tela-ponto` (15), `tela-ponto-pessoa` (10),
`secao-folha-mes.service` (2), `validade-documento` (12), `folha.domain` (16),
`consolidacao` (3), `repositorio-pendencias-dp.http` (3), `sugeridos-dp.service`
(12), `secao-sugeridos-dp` (4), `pendencias-dp.use-cases` (2),
`secao-folha-empresas` (9), `tela-folha-competencias.service` (8),
`repositorio-ponto.http` (4), `acoes-ponto` (1), `tela-lembretes` (14).
