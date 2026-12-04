# Mutantes do front do candidato

Data: 2026-12-04. Executado pelo subagente dev (haiku) na branch `feat/front-candidato`. Conferência do agente principal: pendente.

Método: um mutante por vez, uma edição exata por arquivo, um spec por vez (`ng test --include`, vitest/jsdom), restauração com `git checkout -- <arquivo>` e `git status` igual ao de antes a cada passo. Sem suíte completa (regra da máquina e escopo da tarefa).

## Números

- Total: 18 mutantes (15 da revisão, contando CSRF e sessão separados, e 3 próprios).
- Mortos na primeira rodada: 17.
- Sobreviventes na primeira rodada: 1 (M09). Teste novo em `cc4bfe0` (`test(frontend): tipo de documento codificado no caminho do envio`); depois disso M09 morre.
- Mortos no fim: 18 de 18.
- Equivalentes: nenhum identificado.

## Tabela

| # | Mutante | Spec | Resultado | Falha que matou |
|---|---|---|---|---|
| M01 | cpf: sem checagem dos 11 dígitos iguais | `dominio/cpf.spec.ts` | morto | expected true to be false |
| M02 | cpf: resto com módulo errado (soma % 11) | `dominio/cpf.spec.ts` | morto | expected false to be true |
| M03 | regras-arquivo: tamanho > vira >= | `dominio/regras-arquivo.spec.ts` | morto | expected 'GRANDE' to be null |
| M04 | regras-arquivo: arquivo vazio === 0 vira < 0 | `dominio/regras-arquivo.spec.ts` | morto (2 testes) | expected null to be 'VAZIO' |
| M05 | regras-arquivo: tipo vazio sem a guarda (arquivo.type &&) | `dominio/regras-arquivo.spec.ts` | morto | expected 'FORMATO' to be null |
| M06 | situacao-final: ENVIADO vira !== FALTA | `dominio/situacao-final.spec.ts` | morto | expected true to be false |
| M07 | etapa: aberta invertida | `dominio/etapa.spec.ts` | morto (6 testes) | expected 'CONFIRMACAO' to be 'FECHADA' |
| M08 | adaptador HTTP: sem x-link-token | `infra/repositorio-candidato.http.spec.ts` | morto | expected null to be token |
| M09 | adaptador HTTP: sem encodeURIComponent no tipo | `infra/repositorio-candidato.http.spec.ts` | SOBREVIVENTE na primeira rodada; morto depois do teste novo (cc4bfe0) | Expected one matching request ... %2FNASCIMENTO%3FX |
| M10 | desfecho-erro: 404 vira MENSAGEM | `aplicacao/desfecho-erro.spec.ts` | morto | expected { tipo: 'MENSAGEM' } to deeply equal LINK_INVALIDO |
| M11 | interceptor CSRF: sem ehRotaPublica | `nucleo/http/interceptor-csrf.spec.ts` | morto (2 testes) | Expected no open requests, found 1: PUT /publico/admissao/dados |
| M12 | interceptor de sessão: sem !ehRotaPublica | `nucleo/http/interceptor-sessao.spec.ts` | morto | TypeError em vez de status 401 |
| M13 | guarda de token: sem replaceUrl | `apresentacao/guarda-token.spec.ts` | morto | replaceState com argumentos errados |
| M14 | tela de dados: sem guarda enviando() | `apresentacao/tela-dados-pessoais.spec.ts` | morto | spy chamado 2 vezes, esperado 1 |
| M15 | lista de documentos: sem guarda enviandoTipo() | `apresentacao/lista-documentos.spec.ts` | morto | spy chamado 2 vezes, esperado 1 |
| M16 | data de nascimento: > vira >= (futuro aceito no dia de hoje) | `dominio/dados-pessoais.spec.ts` | morto | mensagem de futuro aparece onde deveria ser undefined |
| M17 | salvar dados: sem trim do RG | `aplicacao/salvar-dados.use-case.spec.ts` | morto | payload sem trim |
| M18 | salvar dados: sem trim do endereço | `aplicacao/salvar-dados.use-case.spec.ts` | morto | payload sem trim |

## Notas

- Os 14 da revisão somavam 14 itens; o item de interceptores (CSRF e sessão) virou 2 mutantes, por isso 15 da revisão.
- M09 foi o único sobrevivente: nenhum teste usava tipo com `/` ou `?`. O caso novo cobre isso.
- Cada mutante foi restaurado com `git checkout --`. Após o último, `git status` mostra só o que foi commitado (sem resíduo de mutante).

## NÃO verificado

- Mutantes fora dos 18 (não há ferramenta de mutação automática; a lista é manual).
- Suíte completa com mutantes: não rodada, por regra (só specs afetados).
- Equivalentes: não houve análise formal; "nenhum" vale para a lista acima.
- Mutantes na tela de admissão, guarda de rota e serviços fora de `candidato/`: fora do escopo desta tarefa.
