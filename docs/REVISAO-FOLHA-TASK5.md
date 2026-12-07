# Revisão da task 5 de Folha

Data 2026-12-07. Implementação por Codex GPT-6.2 Sol, esforço medium, no lugar do Haiku indisponível. Revisão independente e correções por outro agente Codex GPT-6.2 Sol, esforço medium, no lugar do Sonnet indisponível. Branch `feat/folha-competencia`, base `develop` em `bb5fbe3`.

## Integração da task 4 na branch da task 5

- Em 2026-12-07, Codex GPT-6.2 Sol resolveu cinco conflitos entre `feat/folha-competencia` (`3d7f51e`) e `origin/develop` (`7ccab34`). O schema, os registros do módulo Folha, os recursos auditados, a limpeza de testes e o contrato preservam as duas entregas. As duas migrações preservam o SQL original, incluindo RLS, grants e chaves estrangeiras.
- Prisma Client gerado. Build, lint dos arquivos TypeScript resolvidos e `git diff --cached --check` passaram.
- Duas instâncias novas de PostgreSQL 16 aplicaram as 28 migrações. As suítes rodaram com o papel da aplicação em UTC, America/Sao_Paulo e Asia/Tokyo. Mestres e convenções passaram 13/13 por fuso. Competência e consolidação passaram 4/4 por fuso.
- Cada contêiner descartável foi removido. A porta 55439 ficou sem listener após cada lote.
- Dois mutantes da integração removiam, separadamente, o registro de `ConvencoesController` e de `CompetenciasController`. Os testes HTTP mataram ambos ao receberem 404 no lugar dos status previstos. Zero sobreviventes e zero equivalentes. O módulo foi restaurado após cada mutação.
- O `graphify update .` após a resolução atualizou o grafo AST sem LLM. O grafo passou a ter 5.935 nós e 14.559 arestas.

## Correções da revisão independente

- Vínculos sem jornada e marcação preservam ajustes mensais do Ponto ligado. Afastamentos precedem férias em dias sobrepostos, inclusive no caminho sem marcações. A leitura busca apenas ausências que ocupam o vínculo e tocam a competência.
- O PATCH valida dias e minutos pela extensão da competência e exige que cada afastamento toque o mês. Um afastamento iniciado antes do mês preserva a data original.
- O recibo informa a data retornada pela gravação. Quedas antes da conclusão e falhas na confirmação do commit têm mensagens distintas, sem nova gravação automática. O teste simula perda de confirmação.
- O controller declara ADMIN e ANALISTA. A aplicação continua obtendo escritório e usuário do token. RLS e FKs compostas protegem escritório e empresa no banco.

## Verificação independente

- Em 2026-12-07, Codex GPT-6.2 Sol confirmou 11/11 unitários de competência em UTC, America/Sao_Paulo e Asia/Tokyo e 5/5 da leitura do Ponto em UTC. Build e lint dos arquivos revisados passaram.
- Banco novo em PostgreSQL 16 com 27 migrações. E2E 4/4 em cada um dos três fusos usando o papel da aplicação, com RLS e grants ativos. Testou o recorte mensal, o PATCH por data, o rollback após substituição e as travas concorrentes. Uma correção manteve `FOR NO KEY UPDATE`, que impediu outro escritor e permitiu a trava de referência `FOR KEY SHARE`.
- A janela noturna soma madrugada e noite nos dias civis e desconta intervalos. O Ponto armazena uma sequência de batidas por dia civil em ordem crescente, de modo que o teste usa registros distintos de cada lado da meia-noite.
- O contêiner foi removido e a porta 55438 ficou sem listener.

## Mutantes da revisão independente

| Defeito injetado | Resultado |
|---|---|
| Apagar o ajuste mensal quando faltam jornada e marcações | Morto pela verificação do banco de horas |
| Contar férias sobrepostas ao afastamento | Morto pela verificação das pendências |
| Aceitar afastamento encerrado antes do mês | Morto pela validação do PATCH |
| Omitir a janela noturna após a meia-noite | Morto pela verificação dos minutos noturnos |
| Registrar resultado desconhecido como falha comprovada | Morto pela simulação da confirmação perdida |
| Retornar o relógio local como data do recibo | Morto pela verificação da data retornada pelo banco |

Seis mortos, zero sobreviventes e zero equivalentes. Cada mutação foi restaurada antes da próxima execução.

## Verificações da implementação

- Prisma Client gerado, build do backend e ESLint dos arquivos alterados.
- Unitários de competência 6/6 em cada fuso UTC, America/Sao_Paulo e Asia/Tokyo. Regressão da leitura do Ponto 5/5.
- E2E HTTP com aplicação real. O PostgreSQL 16 descartável recebeu 27 migrações e usou o papel de runtime da aplicação, com RLS e grants ativos.
- E2E com 3/3 em cada fuso UTC, America/Sao_Paulo e Asia/Tokyo. Exercitou Ponto ligado e desligado, isolamento, grants, duplicata, reconsolidação e correção auditada.
- Falha controlada dentro da transação real após a substituição confirmou preservação da linha corrigida e rollback da nova auditoria.
- Contêiner descartável removido e porta 55437 conferida sem listener.

## Mutantes da implementação

| Defeito injetado | Resultado |
|---|---|
| Ignorar limite mensal de HE50 | Morto pelo cenário de três vínculos |
| Trocar `FOR NO KEY UPDATE` por `FOR UPDATE` | Morto pela checagem da trava usada na reconsolidação |
| Permitir PATCH quando a competência está CALCULADA | Morto pela rejeição da transição |
| Omitir as pendências de DSR, férias e afastamentos | Morto pelos cenários de consolidação e ausência |

Quatro mortos, zero sobreviventes e zero equivalentes. Arquivos originais restaurados após cada mutação.

## NÃO verificado

- Suíte completa e testes de volume no teto de 2.000 vínculos. A trava cobre os escritores da competência. As fontes do Ponto são lidas em consultas de uma transação `READ COMMITTED`, sujeitas a mudanças confirmadas entre consultas. A concorrência entre a consolidação e edições dessas fontes ficou sem exercício.
- Perda real de conexão durante o commit. O teste da resposta de resultado desconhecido simula essa condição e comprova uma única chamada de escrita.
- DSR apurado, abono e espécie previdenciária. A task 8 resolve as fontes e a task 10 bloqueia cálculo com pendências por vínculo.
- Extração AST de SQL no graphify: incompleta por ausência de tree-sitter-sql. Grafo atualizado em 2026-12-07 pelo Codex na worktree isolada.

- Conferência independente do principal (Codex), em 2026-12-07 antes da resolução dos conflitos, confirmou 11/11 testes de competência.
