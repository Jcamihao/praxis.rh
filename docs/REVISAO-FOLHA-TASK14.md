# Revisão da Task 14 da folha: exportação canônica (JSON + CSV)

Data: 2026-12-10. Branch `feat/folha-exportacao` (worktree `praxis-folha-task14b`), base `develop`. Executado por: dev (haiku) do praxis.rh. **Conferência independente do agente principal: pendente** (diff, testes e integração real ainda não lidos por ele).

## Commits

- `181696a` refactor(exportacao): escritor CSV compartilhado com a folha
- `2a7372c` feat(folha): exportacao canonica JSON e CSV com limite e auditoria

## Números verdes (2026-12-10)

Unitários (3 fusos: UTC, America/Sao_Paulo, Asia/Tokyo, um arquivo por vez, `--runInBand`):

| Spec | UTC | SP | Tóquio |
|---|---|---|---|
| `exportacao/csv-escrita.spec.ts` (novo) | 5 | 5 | 5 |
| `exportacao/csv-admissao.spec.ts` | 26 | 26 | 26 |
| `exportacao/limite-exportacao.spec.ts` (+3) | 8 | 8 | 8 |
| `exportacao/exportacao.service.spec.ts` | 17 | 17 | 17 |
| `folha/regras/exportacao-canonica.spec.ts` (novo) | 23 | 23 | 23 |
| `folha/exportacao-folha.service.spec.ts` (novo) | 12 | 12 | 12 |
| `folha/exportacao-folha-dto.spec.ts` (novo) | 11 | 11 | 11 |

E2E (Postgres 16 descartável, porta 5621, banco novo, todas as migrations):

| Arquivo | Resultado |
|---|---|
| `test/folha-exportacao.e2e-spec.ts` (novo) | 18/18; repetido 15 vezes, 15/15 verdes (com pausas de 5 s entre lotes de 5) |
| `test/exportacao.e2e-spec.ts` (admissão) | 25/25 |
| `test/grants.e2e-spec.ts` | 53/53 |
| `test/folha-calculo` / `folha-fechamento` / `folha-consolidacao` / `folha-mestres` / `folha-rescisao` / `folha-modulo` | 7 / 12 / 5 / 17 / 14 / 5 |
| serial: `exportacao-falha` / `exportacao-trava` / `rls` | 2 / 1 / 13 |

Build e qualidade: `nest build` passa. ESLint e Prettier limpos nos arquivos tocados. `tsc --noEmit` do projeto: 51 erros, **todos em specs de outras tasks** (dívida antiga); nenhum nos arquivos desta task.

## Incidente de infra

Na primeira rodada de repetição, o container Postgres da sessão (`praxis-folha-task14b-pg`, `--rm`, 384m) sumiu no meio da execução e todas as 18 provas falharam com "Can't reach database server". Não achei a causa (sem log: `--rm`). Recriei o container com os mesmos parâmetros, rodei as migrations de novo e repeti a suíte do zero. Os números acima são da segunda subida. Suspeita a checar: OOM no limite de 384m, ou remoção externa de containers. Nenhum outro container foi tocado.

## Mutantes

25 mutantes, um por vez, cada um revertido com `git checkout` do arquivo commitado. Status do repositório limpo entre eles. Só os specs afetados rodaram, mais o e2e novo quando o mutante cabe nele.

| ID | Mutante | Mortos por | Sobreviventes |
|---|---|---|---|
| M01 | exporta CALCULADA (sem checar estado nem fechadaEm) | folha/exportacao-folha.service.spec.ts, e2e | nenhum |
| M02 | DEDUCAO somando em proventos | folha/regras/exportacao-canonica.spec.ts, e2e | nenhum |
| M03 | ordem de linhas instavel | folha/regras/exportacao-canonica.spec.ts | nenhum |
| M04 | ordem de verbas sem evento | folha/regras/exportacao-canonica.spec.ts | nenhum |
| M05 | sem escape de aspas/virgula (RFC 4180) | exportacao/csv-escrita.spec.ts, exportacao/csv-admissao.spec.ts | nenhum |
| M06 | sem protecao contra injecao de formula | exportacao/csv-escrita.spec.ts, exportacao/csv-admissao.spec.ts | nenhum |
| M07 | valor em reais float no CSV | folha/regras/exportacao-canonica.spec.ts, e2e | nenhum |
| M08 | base trocada por tratamento (fgts antes de inss) | folha/regras/exportacao-canonica.spec.ts, e2e | nenhum |
| M09 | 404 de empresa virando 200 | folha/exportacao-folha.service.spec.ts, e2e | nenhum |
| M10 | 404 de competencia virando 200 | folha/exportacao-folha.service.spec.ts, e2e | nenhum |
| M11 | sem limite | folha/exportacao-folha.service.spec.ts, e2e | nenhum |
| M12 | limite folha 31 (fora do regime da admissao) | exportacao/limite-exportacao.spec.ts, e2e | nenhum |
| M13 | limite compartilhado com admissao (mesmo balde) | exportacao/limite-exportacao.spec.ts | nenhum |
| M14 | sem auditoria EXPOROU | folha/exportacao-folha.service.spec.ts, e2e | nenhum |
| M15 | auditoria fail-open (fire and forget) | folha/exportacao-folha.service.spec.ts, e2e | nenhum |
| M16 | competencia sem filtro de escritorio | folha/exportacao-folha.service.spec.ts | e2e |
| M17 | linhas sem filtro de escritorio | folha/exportacao-folha.service.spec.ts | e2e |
| M18 | sem @RequerModulo FOLHA | e2e | nenhum |
| M19 | sem Cache-Control no-store | e2e | nenhum |
| M20 | fechadaEm com relogio do momento (nao deterministico) | e2e | src/folha/exportacao-folha.service.spec.ts |
| M21 | regex de competencia relaxada | folha/exportacao-folha-dto.spec.ts | nenhum |
| M22 | mensagem 422 trocada | folha/exportacao-folha.service.spec.ts, e2e | nenhum |
| M23 | BOM removido do CSV | exportacao/csv-escrita.spec.ts, exportacao/csv-admissao.spec.ts, e2e | nenhum |
| M24 | CRLF trocado por LF | exportacao/csv-escrita.spec.ts, exportacao/csv-admissao.spec.ts | nenhum |
| M25 | NUL nao removido | exportacao/csv-escrita.spec.ts, exportacao/csv-admissao.spec.ts | nenhum |

Resumo: **25 mortos, 0 sobreviventes, 0 equivalentes declarados.**

Observações:
- M16 e M17 (sem filtro de `escritorioId` na competência e nas linhas): mortos só pelo unitário. O e2e não pega porque o RLS do banco já isola o escritório (defesa em profundidade). Vale como cobertura real, pelo spec.
- M20 (`fechadaEm` com o relógio do momento): mutante só pelo e2e de determinismo. O spec unitário do service não confere `fechadaEm`; o teste de cobertura já está no e2e.
- M15 (auditoria fire-and-forget): derrubou a suíte e2e inteira (18 falhas), não só o caso de falha. A morte é real, mas o sinal é grosseiro.
- M18 e M19 (sem `@RequerModulo` e sem `no-store`): só o e2e cobre. Não há spec de controller.

## Desvios (registrados no contrato 10-I e no plano)

1. Sem `descricao` de verba no arquivo: não é gravada. O código é a chave estável.
2. Sem FGTS/CPP/RAT por linha: o custo é apurado por ano (10-F) e não fica gravado por linha. Não recalculei nada na exportação.
3. Sem verbas `INFORMATIVO`: o enum `TipoEventoVerba` tem só PROVENTO e DEDUCAO. A checagem "informativa não soma" não tem alvo real; não criei a verba.
4. Ordem das verbas: por `evento`, depois `codigo` (igual ao `GET /linhas`), porque não existe coluna de ordem gravada.
5. Coluna `base` do CSV: uma base por verba, pela regra do contrato 10-I. A validar com o contador.
6. Limite: balde próprio para o recurso FOLHA (mesmo máximo e janela da admissão). Decisão de implementação.
7. `empresa` no JSON leva nome e CNPJ (dado da empresa). Risco de MEI: a validar.
8. Escritor de CSV extraído para `src/exportacao/csv-escrita.ts`. A saída da admissão não mudou (suite da admissão verde).

## Decisões para o dono

1. Coluna `base` do CSV: a regra de 10-I está certa? (inss > irrf > fgts; vazio se nenhuma)
2. Empresa no arquivo com nome e CNPJ: manter, ou sair o nome?
3. Limite: dois baldes (admissão e folha) ou um só?
4. Verba informativa e FGTS/CPP/RAT por linha: entram numa próxima task, ou ficam fora do contrato?

## NÃO verificado

- Conferência independente do agente principal (diff, testes, integração real).
- Suíte unitária completa de `src/folha` (só os specs novos e os de exportação rodaram nos 3 fusos).
- Lint do projeto inteiro (só os arquivos tocados).
- RLS específica da folha (não há `folha-rls` no branch; o RLS geral rodou no serial).
- Repetição 30x (feita 15x).
- Mutantes de papel (ADMIN/ANALISTA) e de ordem de auditoria depois da resposta (o service grava a auditoria dentro da transação, antes do retorno; não mutei esse ponto de forma separada).
- Adaptador de ERP: fora de escopo (decisão aberta nº 1).
- Nenhum `git fetch`: o estado do remoto não foi conferido.
- `graphify update .` não rodado (regra do brief).
