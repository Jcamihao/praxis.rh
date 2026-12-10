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

## Rodada 2 (2026-12-10): correções da revisão sonnet

Achados tratados:
- **A1** (ordem das verbas): JSON e CSV ordenavam `evento` por string (DEDUCAO antes de PROVENTO); o GET ordena pelo enum (PROVENTO antes). Agora o rank do enum. E2E compara verba a verba com o GET, sem `.sort()`.
- **A2**: JSON ganha `baseCalculo` (`FolhaVerba.base`), `avisos` e `calculadaEm` (gravados, nunca `now()`). Versão segue 1. Os textos de aviso vêm de constantes fixas das regras (sem interpolação, sem nome de pessoa). Teste de chaves exatas por objeto (pega campo novo vazando, ex.: `nome`).
- **M3** (CSV tipado): célula inteira segura sai sem neutralização (`-123` sai `-123`); texto segue neutralizado (`'-123`, `'=1+1`). Admissão continua só texto, saída igual (26/26).
- **M1**: contrato diz que o JSON é a fonte completa e o CSV é resumo; coluna `base` = categoria única por prioridade inss > irrf > fgts. Alternativa de colunas separadas fica como decisão aberta do dono; cabeçalho não muda.
- **M2**: CNPJ mantido no JSON; nome da empresa é decisão pendente do dono (registrado no contrato 10-I).
- **M4**: "sem teto de tamanho" e "contador em memória por instância" registrados em Desafios e riscos do handoff.
- **B1**: contrato diz que 404, 422 e 5xx também consomem o limite; comentário do controller trocou "pagamento" por "valores de folha".
- **B5**: teste de chaves exatas (acima).
- FGTS/CPP/RAT por linha e `descricao` ficam fora; registrado como pendência do dono ou de task futura.

Verificação (2026-12-10):
- Unitários tocados nos fusos UTC, America/Sao_Paulo e Asia/Tokyo, 7 arquivos cada: csv-escrita 8, csv-admissao 26, limite-exportacao 8, exportacao.service 17, exportacao-canonica 24, exportacao-folha.service 12, exportacao-folha-dto 11. Todos verdes nos 3 fusos.
- E2E `folha-exportacao`: 19/19; repetido 15x em lotes de 5 (pausa de 5 s): 15/15.
- E2E da admissão: exportacao 25/25; exportacao-falha 2/2 (serial); exportacao-trava 1/1 (serial); grants 53/53.
- E2E de folha: calculo 7, consolidacao 5, fechamento 12, mestres 17, modulo 5, rescisao 14, folha 6, sem-dinheiro 7, folha-rls 18 (serial). Todos verdes.
- eslint nos arquivos tocados, prettier --check e `nest build`: sem erro.
- tsc: nenhum erro nos arquivos desta task. Os erros que aparecem em `test/exportacao-fixtures.ts` e `test/exportacao.e2e-spec.ts` já vêm da admissão (não estão no diff desta branch).
- Contêiner `praxis-folha-task14b-pg` parado; porta 5621 livre (ss -ltn).

Mutantes (rodada 2): 28, todos mortos. Não houve equivalente para a folha. Resultado por mutante:
- M01 exporta CALCULADA (sem checar estado nem fechadaEm): morto por exportacao-folha.service.spec.ts, e2e.
- M02 DEDUCAO somando em proventos: morto por exportacao-canonica.spec.ts, e2e.
- M03 ordem de linhas instavel: morto por exportacao-canonica.spec.ts.
- M04 comparador de evento por string (ordem diferente do enum): morto por exportacao-canonica.spec.ts, e2e.
- M05 sem escape de aspas/virgula (RFC 4180): morto por csv-escrita.spec.ts, csv-admissao.spec.ts.
- M06 sem protecao contra injecao de formula: morto por csv-escrita.spec.ts, csv-admissao.spec.ts.
- M07 valor em reais float no CSV: morto por exportacao-canonica.spec.ts, csv-escrita.spec.ts, e2e (vivo so em csv-admissao.spec.ts, equivalente para a admissao, que nao tem numero).
- M08 base trocada por tratamento (fgts antes de inss): morto por exportacao-canonica.spec.ts, e2e.
- M09 404 de empresa virando 200: morto por exportacao-folha.service.spec.ts, e2e.
- M10 404 de competencia virando 200: morto por exportacao-folha.service.spec.ts, e2e.
- M11 sem limite: morto por exportacao-folha.service.spec.ts, e2e.
- M12 limite folha 31 (fora do regime da admissao): morto por limite-exportacao.spec.ts, e2e.
- M13 limite compartilhado com admissao (mesmo balde): morto por limite-exportacao.spec.ts.
- M14 sem auditoria EXPOROU: morto por exportacao-folha.service.spec.ts, e2e.
- M15 auditoria fail-open (fire and forget): morto por exportacao-folha.service.spec.ts, e2e.
- M16 competencia sem filtro de escritorio: morto por exportacao-folha.service.spec.ts (vivo so em e2e, equivalente para a admissao, que nao tem numero).
- M17 linhas sem filtro de escritorio: morto por exportacao-folha.service.spec.ts (vivo so em e2e, equivalente para a admissao, que nao tem numero).
- M18 sem @RequerModulo FOLHA: morto por e2e.
- M19 sem Cache-Control no-store: morto por e2e.
- M20 fechadaEm com relogio do momento: morto por e2e (vivo so em exportacao-folha.service.spec.ts, equivalente para a admissao, que nao tem numero).
- M21 regex de competencia relaxada: morto por exportacao-folha-dto.spec.ts.
- M22 mensagem 422 trocada: morto por exportacao-folha.service.spec.ts, e2e.
- M23 BOM removido do CSV: morto por csv-escrita.spec.ts, csv-admissao.spec.ts, e2e.
- M24 CRLF trocado por LF: morto por csv-escrita.spec.ts, csv-admissao.spec.ts.
- M25 NUL nao removido: morto por csv-escrita.spec.ts, csv-admissao.spec.ts.
- M26 base removida do select (baseCalculo some): morto por e2e.
- M27 neutralizar numero (-123 vira texto com apostrofo): morto por csv-escrita.spec.ts (vivo so em csv-admissao.spec.ts, equivalente para a admissao, que nao tem numero).
- M28 vazamento de campo novo no JSON (nome da vinculo): morto por exportacao-canonica.spec.ts.

Observação: M16 e M17 (filtro de escritório) só o unit pegou; o e2e não tem caso de colisão de id entre escritórios, e o RLS do banco também isolaria a linha.

## NÃO verificado (rodada 2)

- Merge com a develop atual (`b47f8d7`): a branch tem a develop `9adfff7`, não os commits novos (holerite task 12, estabilidade de maternidade). Conflito provável em `docs/CONTRATO-FOLHA.md` (10-G, 10-H). Não feito nesta rodada.
- `git fetch`: estado do remoto não conferido.
- `graphify update .`: não rodado (pedido do coordenador).
- Adaptador de ERP: fora de escopo (decisão aberta nº 1 do dono).
- Commit `9440eea`: o trailer `Co-Authored-By` ficou na mesma linha do corpo da mensagem, não numa linha própria. Não amendei (regra: nunca amend). Cosmético.
- Limite em múltiplas instâncias: não testado (contador em memória, valerá por instância).
