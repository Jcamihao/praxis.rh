# Mutantes da busca de admissões (R3, Tasks 1 e 2)

Atualizado em 2026-12-03. Contrato: `docs/CONTRATO-R3-BUSCA.md`. Conferido por: dev (Claude Haiku 5.5); conferência independente do agente principal pendente.

## Método

- Um mutante por vez, no arquivo de produção, aplicado por script e restaurado com `git checkout -- <arquivo>` ao fim de cada rodada.
- Para cada mutante rodou-se só o(s) arquivo(s) de teste afetado(s), parando no primeiro vermelho. Por isso, para mutantes mortos no unitário, o e2e não foi rodado.
- Jest em `--runInBand`, um arquivo por vez, com `nice -n 19 ionice -c3 taskset -c 0,1`.

## Resultado

| # | Mutante | Resultado | Matou (primeiro arquivo vermelho) |
|---|---|---|---|
| M1 | `where` sem `escritorioId` (busca) | morto | `admissoes.service.spec.ts` (2 casos) |
| M2 | filtra só as primeiras `limite` linhas antes de filtrar pelo termo | morto | `admissoes.service.spec.ts` |
| M3 | `total` da varredura em vez do filtrado | morto | `admissoes.service.spec.ts` |
| M4 | `limitado` sempre falso | morto | `admissoes.service.spec.ts` |
| M5 | `limitado` ignora o teto injetado (usa `TETO_BUSCA`) | morto | `admissoes.service.spec.ts` |
| M6 | ignora `status` na busca | morto | `admissoes.service.spec.ts` |
| M7 | loga o termo digitado | morto | `admissoes-busca.e2e-spec.ts` (captura de stdout) |
| M8 | termo sem normalização (acento e caixa) | morto | `busca.spec.ts` |
| M9 | compara só o nome do candidato, não a empresa | morto | `busca.spec.ts` |
| M10 | normalização sem remoção de acento (em `comum/`) | morto | `normalizar-busca.spec.ts` |
| M11 | remove o atalho `termo vazio acha tudo` | **equivalente** | não mata: `includes('')` já é verdadeiro. Guarda redundante, mantida por clareza |

Mortos: 10. Sobreviventes: 0. Equivalentes: 1 (M11).

## Números verdes (2026-12-03, dev Claude Haiku 5.5)

- Unitários: `normalizar-busca` 2, `busca` 7, `admissoes.service` 18, `admissoes.controller` 7, `conferencia.service` 32, `painel` 6, `pessoas.service` 27.
- e2e: `admissoes-busca` 14 (5 repetições seguidas, mais uma em cada fuso UTC, America/Sao_Paulo e Asia/Tokyo: 14/14 em todas); `admissoes` 18 (linha de base 18); `publico` 36 (linha de base 36); `pessoas` 10.
- Build, lint, `format:check` e `scan:segredos` verdes.

## NÃO verificado

- Suíte completa (unitária e e2e) não foi rodada: só os arquivos ligados à busca, por causa do limite de carga da máquina.
- Seriais (`jest-e2e-serial.json`, RLS) não rodados depois da mudança.
- Busca com 500 linhas reais não testada no banco: o teto foi checado por injeção de parâmetro e por unitário com fake.
- Custo: a busca decifra o nome de até 500 pessoas por chamada (uma leitura por linha, igual ao `listar`). Não medido.
- Mutantes de rota (controller) não foram rodados; a regra de identidade do controller tem teste unitário próprio.
