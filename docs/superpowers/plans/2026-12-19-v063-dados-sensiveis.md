# Plano v0.6.3: e-mail do candidato cifrado, chave PIX informativa e busca de pessoas além de 500

> **Para quem executa:** um subagente por tarefa, nesta ordem (haiku implementa, sonnet revisa, o agente principal confere). Itens de dado sensível sempre têm revisor sonnet. Regras de máquina leve do dono valem (`nice -n 19 ionice -c3 taskset -c 0,1`, Jest `--runInBand` um arquivo por vez, build/lint/teste nunca juntos, contêiner descartável com porta livre conferida). Testes em um fuso (America/Sao_Paulo) e só dos arquivos tocados.

**Data:** 2026-12-19. **Base:** `develop` (v0.6.2 no ar: backend v0.6.1, front v0.6.2). **Branch:** `feat/v063-dados-sensiveis` (uma por tarefa se o revisor preferir: `feat/v063-email-cifrado`, `feat/v063-pix`, `fix/v063-busca-pessoas`).

**Decisões do dono (2026-12-19):** (5) cifrar `Pessoa.email`; (8) PIX só informativo e cifrado, dentro do JSON cifrado `dadosBancarios`, sem migration; a regra "sem dinheiro" da Folha ganha exceção só para esse campo; (9) importação de pessoas fica fora deste plano (condicional à empresa do piloto). Tabelas legais de 2027 ficam fora: exigem valores oficiais confirmados pelo dono ou pelo contador; **não inventar**.

## Restrições globais

- Clean Architecture, Clean Code e SOLID; siga o padrão do módulo tocado; nada de refatoração fora do escopo.
- Isolamento: identidade vem do token; RLS FORCE não muda. Nenhuma tabela nova.
- **Sem migration neste release.** O e-mail é cifrado com a chave mestra do app, que o SQL não tem. O backfill é um job (como `escritorio:testes-vencidos`), não migration. Isso evita de vez a armadilha da v0.6.0 (UPDATE sob FORCE RLS sem contexto afeta 0 linhas).
- Nunca registrar e-mail, chave PIX ou conta em log, auditoria, mensagem de erro ou saída de job (só contagens).
- Falha em etapa auxiliar depois do commit não desfaz o sucesso.

## Revisão de foco (o que um teste comum não pega)

1. E-mail legado em claro ainda no banco com o código novo no ar: a leitura precisa aceitar os dois formatos, senão o lembrete e o link da admissão deixam de sair.
2. Job de backfill concorrendo com uma gravação nova: não pode sobrescrever e-mail novo já cifrado com o valor antigo.
3. Job rodado duas vezes, ou interrompido no meio: idempotente, sem recifrar o que já está cifrado.
4. Chave PIX do tipo CPF ou telefone: é dado pessoal; cifrada, nunca em log, auditoria nem resposta de erro; resposta mascarada onde a tela não precisa do valor inteiro.
5. Busca com mais de 500 pessoas no escritório: quem é mais antigo precisa aparecer; escritório com 5.000+ pessoas não pode travar a requisição.
6. A exceção do guard "sem dinheiro" não pode abrir rota, coluna, estado ou módulo de pagamento: só o campo `chavePix` dentro do JSON.

---

## Tarefa 1: e-mail do candidato cifrado (leitura dupla, escrita cifrada, job de backfill)

**Arquivos:**
- Modificar: `backend/src/pessoas/campos.ts` (incluir `email` em `CAMPOS_CIFRADOS`, fora de `CAMPOS_CANDIDATO`, que é a lista do formulário público).
- Criar: `backend/src/pessoas/email-pessoa.ts` (+ `.spec.ts`): `cifrarEmailPessoa(cripto, escritorioId, pessoaId, email): string` e `lerEmailPessoa(cripto, escritorioId, pessoaId, valor: string | null): string | null`. Regra: valor com `@` é legado em claro (devolve como está); valor sem `@` é cifrado (decifra com o AAD de `aadDaPessoa('email', ...)`); `null` devolve `null`. Formato cifrado: `VERSAO.kid.iv.tag.ct` em base64url, nunca contém `@`.
- Modificar: `backend/src/admissoes/admissoes.service.ts` (linhas ~262-280: gravar `cifrarEmailPessoa`; linhas ~345-350 e ~445-460: ler com `lerEmailPessoa`). Procure qualquer outra leitura de `pessoa.email` com `grep -rn "email" backend/src --include=*.ts` fora de `usuario`: hoje só admissões.
- Criar: `backend/src/ferramentas/cifrar-email-pessoas.ts` (+ spec) e o script `pessoas:cifrar-email` em `backend/package.json`. Papel dono (`DATABASE_URL_OWNER`, como `testes-vencidos.ts`); para cada escritório, abre transação com `app.current_escritorio_id`; lê em lotes de 200 por `(id)` as pessoas com `email` contendo `@`; para cada uma faz `UPDATE "Pessoa" SET "email" = <cifrado> WHERE id = $1 AND "email" = <valor lido>` (comparar e trocar: se outra gravação já trocou, afeta 0 linhas e é contado como "ja cifrado"). Opções `--dry-run` e `--escritorio <uuid>`. Saída só com contagens (`lidas`, `cifradas`, `ja_cifradas`, `falhas`); código de saída 1 se `falhas > 0`.
- Modificar: `backend/scripts/ensaio-migracao/`: a semente já tem `Pessoa.email` em claro; incluir no ensaio a execução do job depois do migrate e uma verificação `SELECT count(*) FROM "Pessoa" WHERE "email" LIKE '%@%'` igual a 0 depois.
- Testes: unit das duas funções (legado, cifrado, nulo, AAD errado falha, AAD de outra pessoa falha); unit do job (idempotência, dry-run não grava, compara-e-troca com gravação concorrente simulada, saída sem e-mail); e2e: criar admissão com e-mail → coluna no banco sem `@` e API/lembrete lê o valor certo; pessoa legada (inserida em claro pelo dono) ainda recebe o lembrete; depois do job a coluna não tem `@`.

- [ ] Passo 1: escreva os testes da regra pura e veja falhar.
- [ ] Passo 2: implemente `email-pessoa.ts` e troque gravação/leitura em admissões.
- [ ] Passo 3: e2e de admissão (grava cifrado, lê certo, legado lê certo).
- [ ] Passo 4: job + testes; ensaio de migração estendido (`ensaio-migracao.sh v0.6.1`) com o job no fim.
- [ ] Passo 5: eslint/prettier/tsc nos arquivos tocados.

**Pronto quando:** nenhum e-mail novo é gravado em claro; legado ainda funciona; o job zera os `@` no ensaio e é idempotente.

## Tarefa 2: chave PIX informativa e cifrada

**Arquivos:**
- Modificar: `backend/src/folha/mestre-dto.ts` (`DadosBancariosDto`, hoje `banco`, `agencia`, `conta`): acrescentar `chavePix?: ChavePixDto` com `tipo` em `CPF | CNPJ | EMAIL | TELEFONE | ALEATORIA` e `valor` (texto aparado, até 77 caracteres). Validação por tipo em um validador puro `backend/src/folha/regras/chave-pix.ts` (+ spec): CPF e CNPJ com dígitos verificadores; e-mail com o formato de `comum/validacao`; telefone em `+55` e 10 a 11 dígitos; aleatória em UUID. Valor inválido responde 400 sem repetir o valor.
- Modificar: `backend/src/folha/mestres.service.ts` (linhas ~242 e ~352-362 já cifram o JSON inteiro de `dadosBancarios`: conferir que `chavePix` entra no JSON cifrado e volta na leitura); fluxo do candidato (`mestres.service.ts:242`) repassa `chavePix` se vier.
- Auditoria: confirmar que a auditoria de `MestreFolha` não grava o valor (só o nome do campo alterado).
- Modificar: `backend/test/folha-sem-dinheiro.e2e-spec.ts` (lista `PROIBIDAS` com `pix` na linha ~18; regex `MEIOS` na ~98; checagens ~120 e ~194): abrir **uma** exceção nomeada para o identificador `chavePix` dentro de `DadosBancariosDto`; rota, coluna, estado de competência e módulo com `pix`/`pagamento` continuam proibidos. Teste novo prova as duas coisas: `chavePix` passa; uma rota `/folha/pix` falha (mutante).
- Modificar: `docs/CONTRATO-FOLHA.md`, `docs/planos/folha.md`, `docs/legal/inventario-de-dados.md` (nova linha: chave PIX, cifrada, finalidade informativa, nunca usada para pagar).
- Front (mínimo, sem redesenho; o Design oficial vem depois): campo opcional "Chave PIX" (tipo + valor) no formulário de dados bancários da Folha (`frontend/src/app/funcionalidades/folha/`, `mestre-folha.ts` e `tela-folha-pessoa`) e, opcional, no passo de dados da folha do candidato (`candidato/dominio/dados-folha.ts`). Exibição mascarada na leitura (ex.: só os 3 últimos caracteres) onde o valor inteiro não é preciso.
- Testes: unit do validador (um caso válido e um inválido por tipo, CPF com dígito errado); e2e: PUT do mestre grava, coluna no banco é cifrada e sem a chave em claro, GET devolve; auditoria não contém o valor; papel ANALISTA/ADMIN conforme a matriz existente (`matriz-papeis`: nenhuma rota nova); spec do front do formulário.

- [ ] Passo 1: validador puro com testes.
- [ ] Passo 2: DTO e service; e2e do mestre.
- [ ] Passo 3: ajuste do guard com o teste das duas pontas (passa `chavePix`, falha rota `pix`).
- [ ] Passo 4: front mínimo e spec.
- [ ] Passo 5: documentos.

**Pronto quando:** PIX grava cifrado e volta; o guard continua barrando qualquer rota, coluna, estado ou módulo de pagamento; auditoria sem valor.

## Tarefa 3: busca de pessoas além das 500 mais recentes

**Problema (conferido):** `pessoas.service.ts:33` e `:194-206`, e `pessoas-cadastro.service.ts:32` e `:126` leem só as 500 mais recentes e filtram em memória (o nome é cifrado, não dá para buscar no SQL). Acima de 500 a pessoa antiga some da busca sem erro.

**Desenho:** varredura por lotes com cursor `(criadoEm desc, id desc)`, lotes de 500, até achar `LIMITE_RESULTADOS` (50) ou chegar a um teto de **5.000** pessoas lidas; acima do teto a busca para e a resposta não traz erro (limite documentado). Arquivo novo `backend/src/pessoas/varrer-pessoas.ts` (+ spec) com a função pura de lotes (recebe uma função `lerLote(cursor)` e um predicado), usada pelos dois serviços. Sem índice blind-index neste release; se o teto de 5.000 for atingido em produção, abrir tarefa de índice por HMAC.
- Testes: 1.200 pessoas, a antiga (posição 1.100) é achada; teto de 5.000 respeitado (5.001 pessoas, a mais antiga não é achada, e o tempo fica abaixo de 2 s no ambiente de teste); termo vazio devolve só as 50 mais recentes sem varrer tudo; ordem estável.
- [ ] Passo 1: teste de 1.200 pessoas falha hoje. [ ] Passo 2: função de lotes. [ ] Passo 3: trocar os dois serviços. [ ] Passo 4: e2e e medida de tempo.

**Pronto quando:** pessoa na posição 1.100 aparece; busca de 5.000 não passa de 2 s no teste.

## Tarefa 4: revisão, ensaio e release

- [ ] Revisão sonnet (dado sensível): mutantes obrigatórios: gravar e-mail em claro; leitura sem o ramo legado; job sem compara-e-troca; job que loga e-mail; `chavePix` aceita sem validar; exceção do guard larga demais (liberar `pix` em rota); auditoria com o valor; teto da busca removido; cursor sem desempate por `id`.
- [ ] Eu confiro: e2e dos arquivos tocados em um fuso, lint, prettier, `tsc`; **`backend/scripts/ensaio-migracao/ensaio-migracao.sh v0.6.1`** estendido com o job.
- [ ] Atualizar `docs/legal/inventario-de-dados.md` (achado 1 resolvido depois do backfill) e `docs/HANDOFF.md`.
- [ ] **Release (só a pedido do dono):** merge `develop` na `master`, tag `v0.6.3`; backup do banco `pre-v0.6.3` na VPS; imagens de backend e front; `up -d`; **depois** do backend no ar, pegar os ids com `docker exec <postgres> psql -U postgres -d praxis_rh -Atc "select id from \"Escritorio\""` (superusuário; o papel dono não lista escritórios por causa do RLS); rodar o job `pessoas:cifrar-email --dry-run --escritorio <id> ...` e depois sem `--dry-run` (serviço `jobs` do compose, com o ambiente do `migrate`); verificação final como superusuário: `select count(*) from "Pessoa" where email like '%@%'` = 0, e um lembrete de admissão real. **Rollback:** o código antigo lê só em claro, então o rollback do backend **depois** do backfill quebraria os e-mails cifrados: se for preciso voltar, voltar só depois de decifrar de novo com o job inverso (não existe; por isso o dry-run e o backup são obrigatórios) ou manter a v0.6.3.
- [ ] Atualizar o handoff.

## NÃO verificado (ao escrever o plano)

Nada foi implementado. Não conferi se há outra leitura de `Pessoa.email` em consultas SQL cruas, relatórios ou exportações (a busca por `pessoa.email` achou só admissões; o executor repete a busca). Não medi o custo de decifrar 5.000 nomes. Não conferi o conteúdo exato das checagens do guard nas linhas ~98, ~120 e ~194.

## Decisões pendentes do dono

- Quando liberar o release (precisa do pedido explícito, como sempre).
- Se o rollback depois do backfill é aceitável como descrito (recomendado: sim, com backup e dry-run).
- Importação de pessoas: depende da empresa do piloto.
- Decidido (agente principal, 2026-12-19): job `pessoas:cifrar-email` aceita `--escritorio <uuid>` repetido; sem migration; ids dos escritórios vêm do superusuário (ver runbook no Release).
