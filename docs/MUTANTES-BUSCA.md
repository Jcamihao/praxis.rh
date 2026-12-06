# Mutantes da busca de admissões (R3)

Atualizado em 2026-12-03. Contrato: `docs/CONTRATO-R3-BUSCA.md`. Conferido por: dev (Claude Haiku 5.5); conferência independente do agente principal pendente.

## Método

- Um mutante por vez, aplicado por script no arquivo de produção e restaurado com o conteúdo original ao fim de cada rodada (o arquivo já estava com mudanças não commitadas, então não se usou `git checkout`).
- Para cada mutante rodou-se só o(s) arquivo(s) de teste afetado(s), parando no primeiro vermelho. Por isso, para mutantes mortos no unitário, o e2e não foi rodado, salvo onde indicado.
- Jest em `--runInBand`, um arquivo por vez, com `nice -n 19 ionice -c3 taskset -c 0,1`.

## Rodada 2 (limite por usuário, lerNomes, paginação, teto, aparo)

| # | Mutante | Resultado | Matou (primeiro arquivo vermelho) |
|---|---|---|---|
| X1 | limitador removido do controller | morto | `admissoes.controller.spec.ts` |
| X2 | chave do limite sem usuário (`bus:` fixo) | morto | `limite-busca.spec.ts` |
| X3 | `lerNomes` decifra com escritório errado (AAD) | morto | `pessoas.service.spec.ts` |
| X4 | `lerNomes` sem `escritorioId` no where | morto | `pessoas.service.spec.ts` |
| X5 | busca sem ordem `criadoEm desc, id desc` (M1/M4 do revisor) | morto | `admissoes.service.spec.ts` |
| X6 | `take` fixo em 500 em vez do teto injetado (M1/M4 do revisor) | morto | `admissoes.service.spec.ts` |
| X7 | página ignorada (sempre a primeira) | morto | `admissoes.service.spec.ts` |
| X8 | página antes do filtro: corta `limite` linhas antes de filtrar (M2 do revisor) | morto | `admissoes.service.spec.ts` |
| X9 | termo sem aparo de espaços no DTO (M10 do revisor) | morto | `dto.spec.ts` |
| X10 | filtro de limite removido da rota buscar | morto | `admissoes.controller.spec.ts` |

Rodada 2: 10 mortos, 0 vivos.

## Rodada 1 (mutantes da primeira revisão, ainda válidos)

| # | Mutante | Resultado | Matou |
|---|---|---|---|
| M1 | `where` sem `escritorioId` (busca) | morto | `admissoes.service.spec.ts` |
| M2 | filtra só as primeiras `limite` linhas antes de filtrar | morto | `admissoes.service.spec.ts` |
| M3 | `total` da varredura em vez do filtrado | morto | `admissoes.service.spec.ts` |
| M4 | `limitado` sempre falso | morto | `admissoes.service.spec.ts` |
| M5 | `limitado` ignora o teto injetado | morto | `admissoes.service.spec.ts` |
| M6 | ignora `status` na busca | morto | `admissoes.service.spec.ts` |
| M7 | loga o termo digitado | morto | `admissoes-busca.e2e-spec.ts` (captura de stdout) |
| M8 | termo sem normalização (acento e caixa) | morto | `busca.spec.ts` |
| M9 | compara só o nome do candidato, não a empresa | morto | `busca.spec.ts` |
| M10 | normalização sem remoção de acento (em `comum/`) | morto | `normalizar-busca.spec.ts` |
| M11 | remove o atalho `termo vazio acha tudo` | **equivalente** | não mata: `includes('')` já é verdadeiro |

Rodada 1: 10 mortos, 1 equivalente.

## Totais

- Mutantes: 21 (20 mortos, 1 equivalente, 0 sobreviventes).
- Os 4 sobreviventes apontados pela revisão (M1/M4 de ordem e teto, M2 de paginação, M10 de aparo) agora morrem: X5/X6, X8/X7 e X9.

## Números verdes (2026-12-03, dev Claude Haiku 5.5)

- Unitários verdes: `limite-busca` 7, `dto` 3, `pessoas.service` 30, `admissoes.service` 22, `admissoes.controller` 8.
- e2e `admissoes-busca` 21/21 (UTC; também verde antes do último ajuste, em 21/21), `admissoes` 18, `pessoas` 10, `publico` 36.
- Build, lint, `format:check` e `scan:segredos` verdes. `graphify update .` rodado.

## NÃO verificado

- Suíte completa (unitária e e2e) não foi rodada: só os arquivos ligados à busca e à rota de admissões, por causa do limite de carga da máquina.
- Seriais (`jest-e2e-serial.json`, RLS) não rodados depois das mudanças.
- O limite de 60 por minuto é em memória: com mais de uma instância do backend, cada uma conta à parte. Não há teste de múltiplas instâncias.
- Busca com 500 linhas reais no banco não testada: o teto foi checado por injeção de parâmetro e por unitário com fake.
- Mutantes X1 e X2 não foram rodados no e2e (o unitário já os matou primeiro).
- A busca faz uma consulta de nomes por chamada, mas o custo real com 500 linhas não foi medido.
