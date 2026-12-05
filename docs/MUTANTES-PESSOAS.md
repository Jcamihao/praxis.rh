# Mutantes de Pessoas (backend)

Revisao de seguranca do item Pessoas (feat/pessoas). Cada mutante altera uma linha (codigo ou banco), roda os testes que devem cair (unitarios de `src/pessoas`, e2e `pessoas-cadastro`, `pessoas-vinculos-rls`, `pessoas-rls`, `grants`) e restaura. "Caiu" = primeiro teste que falhou. Mutante de banco: DDL aplicado no banco de teste e desfeito logo depois. Asterisco (*) = rodada de novo depois de escrever o teste que mata o sobrevivente.

## Banco

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| D1 | `NO FORCE ROW LEVEL SECURITY` em Vinculo | morto | pessoas-vinculos-rls "ENABLE e FORCE ativos e a policy tenant_isolation existe" |
| D2 | `GRANT UPDATE ("dataAdmissao")` em Vinculo | morto | pessoas-vinculos-rls "UPDATE de dataAdmissao e negado" |
| D2b | `GRANT UPDATE` na tabela Vinculo inteira | morto | idem |
| D3 | `GRANT UPDATE ("escritorioId")` em Pessoa | morto | pessoas-rls "o app corrige o nome ... mas nao muda escritorioId nem apaga pessoa" |
| D3b | `GRANT UPDATE` na tabela Pessoa inteira | morto | idem |
| D5 | drop do indice parcial de vinculo ativo | morto | pessoas-vinculos-rls "dois vinculos ativos na mesma empresa sao barrados pelo indice parcial" |
| D6 | drop do CHECK `dataDesligamento >= dataAdmissao` | morto | pessoas-vinculos-rls "desligamento antes da admissao e barrado pelo CHECK" |
| D7 | drop do indice unico de admissao | SOBREVIVEU (o service ainda recusa), depois morto | novo: pessoas-vinculos-rls "dois vinculos da mesma admissao sao barrados pelo indice unico" (D7*) |
| D8 | drop da FK composta da admissao | morto | pessoas-vinculos-rls "admissao de outro escritorio e barrada pela FK" |
| D9 | drop da policy `tenant_isolation` | morto | pessoas-vinculos-rls catalogo e "sem contexto de tenant, SELECT devolve zero linhas" |

## Codigo

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| M1a-g | remover `escritorioId` do where (pessoa, empresa, admissao, vinculo no atualizar, listar, detalhe de vinculos, detalhe de admissoes) | SOBREVIVERAM os 7 (a RLS segura em runtime, so a defesa em profundidade cai), depois mortos | novos: vinculos.service.spec "escritorioId em toda consulta" (criar e atualizar) e pessoas-cadastro.service.spec "escritorioId em toda consulta" (listar e obter) |
| M2 | AAD de campo da Pessoa com escritorio fixo `'x'` (cifrar e decifrar) | morto | pessoas.service.spec "grava o nome cifrado com o AAD do id" |
| M5a | `GET /pessoas/:id` sem gravar LEU | morto (unit novo; e2e "grava LEU" tambem cobre) | pessoas-cadastro.service.spec "obter ... grava LEU" |
| M5b | LEU trocado por ALTEROU | morto | idem |
| M6a | nome da pessoa no alvo da auditoria do LEU | morto | idem (alvo e so `Pessoa:id`) |
| M6b | `console.log(cpf)` no detalhe | SOBREVIVEU, depois morto | novo: pessoas-cadastro.service.spec (obter: nenhum console recebe o CPF) |
| M6c | mensagem 400 de data (vinculo) ecoa o valor | SOBREVIVEU, depois morto | novo: regras.spec "mensagens de erro nao ecoam o valor digitado" |
| M6d | mensagem 400 do nome ecoa o valor | SOBREVIVEU, depois morto | novo: validacao.spec "mensagens nao ecoam o valor" |
| M6e | mensagem 400 de rg/endereco ecoa o valor | SOBREVIVEU, depois morto | idem |
| M7a | criar vinculo sem checar ativo (indice ainda protege) | morto | vinculos.service.spec "ja existe vinculo ativo na mesma empresa = 409" |
| M7c | sem checagem no service E sem indice (dois ativos na mesma empresa) | morto | e2e pessoas-cadastro "segundo vinculo ativo na mesma empresa = 409" e "reativar com outro ativo" |
| M8a | desligamento antes da admissao aceito no service | morto | regras.spec "desligamento antes da admissao = 422" |
| M8b | `<` vira `<=` (mesmo dia recusado) | morto | regras.spec "desligamento igual a admissao ou depois = ok" |
| M9a | admissao de outra pessoa aceita | morto | vinculos.service.spec "admissao de outra pessoa ou empresa = 422" |
| M9b | admissao de outra empresa aceita | SOBREVIVEU (o teste so variava a pessoa), depois morto | novo: vinculos.service.spec "admissao da mesma pessoa mas de outra empresa = 422" |
| M9c | admissao que ja gerou vinculo aceita (service) | morto | vinculos.service.spec "admissao que ja gerou vinculo = 409" |
| M10a | PATCH vazio de vinculo aceito | morto | vinculos.service.spec "corpo vazio = 400" |
| M10b | PATCH vazio de pessoa aceito | morto | pessoas-cadastro.service.spec "corpo sem campo de dado = 400" |
| M12a | paginacao: offset sem `-1` | morto | pessoas-cadastro.service.spec "ordena por nome ... pagina de 50" |
| M12b | `total` = linhas lidas, nao achados | morto | pessoas-cadastro.service.spec "busca ignora acento e caixa; pagina alem do fim" |
| M12c | pagina de 51 | morto | pessoas-cadastro.service.spec "pagina de 50" |
| M13a | teto de leitura 500 vira 5000 | SOBREVIVEU, depois morto | novo: pessoas-cadastro.service.spec "le no maximo 500 pessoas" |
| M13b | listar sem `take` | SOBREVIVEU, depois morto | idem |
| M14a | PATCH nao valida os campos (`validarCampo` ignorado; e a mesma funcao do candidato) | morto | pessoas.service.spec "CPF com mascara..." e "CPF invalido lanca 422" |
| M14b | nascimento de hoje aceito | morto | pessoas.service.spec "nascimento hoje (Sao Paulo) e recusado" |
| M16 | reativar sem checar outro ativo (indice protege) | morto | vinculos.service.spec "reativar com outro ativo na mesma empresa = 409" |
| M17a | `GET /pessoas/:id` sem `no-store` | SOBREVIVEU, depois morto | novo: e2e pessoas-cadastro "detalhe ..." confere `cache-control: no-store` |
| M17b | `GET /pessoas` sem `no-store` | SOBREVIVEU, depois morto | idem |
| M18 | situacao: desligamento hoje vira DESLIGADO | morto | regras.spec "desligamento hoje ou no futuro = ATIVO" |
| M19 | filtro ATIVO: `gte` vira `gt` | morto | pessoas-cadastro.service.spec "ATIVO usa vinculo sem desligamento ou com desligamento hoje/futuro" |
| M20 | filtro DESLIGADO: `none` vira `some` | morto | e2e pessoas-cadastro "situacao e empresa" |
| M21 | `criadoPorId` com o id do escritorio | morto | e2e pessoas-cadastro "cria com situacao ATIVO" (FK composta) |
| M22 | `dataDesligamento: null` nao reativa | SOBREVIVEU (o teste so cobria o 409), depois morto | novo trecho no e2e "reativar ... sem outro, reativar = ATIVO" |
| M23 | PATCH de pessoa grava LEU em vez de ALTEROU | morto | e2e pessoas-cadastro "corrige o telefone" |

## Equivalentes e fora de alcance

- **Rota fixa depois de dinamica**: equivalente. `GET /pessoas` nao tem segmento e `POST /pessoas/buscar` e POST com 1 segmento; as dinamicas sao `GET|PATCH :id`, `POST :id/vinculos` e `PATCH /vinculos/:id`. Nenhuma fixa colide com `:id` no mesmo metodo. Ordem do contrato mantida.
- **Vinculo de outro escritorio acessivel**: coberto por M1b (service) e D9/D1 (RLS) e pelo e2e "vinculo de outro escritorio = 404".
- **Auditoria na mesma transacao**: nao mutado (o `registrar` recebe o `tx` da acao; testes de unidade conferem que o `tx` passado e o da transacao).
