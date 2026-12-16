# Item 7 dos conectores: estimativa de reflexo antes de aprovar o pedido de ausência (haiku, medium; revisor sonnet OBRIGATÓRIO: papel, dado de saúde, motor da folha)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-estimativa-reflexo, criada da develop ATUAL (4ef17e9): NÃO traz os itens 4, 5, 2, 1, 8b, 10, 11, 12, 3 (ainda não mergeados; 3, 4, 2, 1 e 8b também mexem em backend/src/folha/calculo.service.ts, competencias.service.ts e regras/entrada.ts: mantenha SEU diff mínimo e localizado, sem reformatar nem reordenar; conflito é resolvido por mim depois). NÃO use praxis-wt-develop. Backend SÓ, nenhuma tela. backend/node_modules é link e o client Prisma gerado nele é de OUTRA branch: ANTES de rodar qualquer coisa rode npx prisma generate nesta branch. Sem migration nem tabela nova. Dinheiro em centavos inteiros.

## Decisão do dono (aprovada 2026-12-16)
Quem vê o reflexo: ADMIN e ANALISTA (os mesmos que aprovam o pedido). A resposta traz SÓ diferenças em centavos, NUNCA o salário nem a linha calculada. Só com FOLHA ligada (ModulosService.estaAtivo; sem FOLHA = 404 como as outras rotas da Folha).

## Estado real a conferir antes de codar (leia, não presuma)
- CalculoService.prepararLinha (privado, ~l.253 de folha/calculo.service.ts) monta a entrada do motor; comporLinha (regras/deducoes.ts) e verbasDeAusencias (regras/proventos-ausencias.ts) são PUROS. calcular() grava via substituir(). A estimativa deve reaproveitar prepararLinha com um parâmetro opcional ausenciaHipotetica e um método público estimarLinha que NÃO persiste nada: confirme que prepararLinha e tudo que ele chama NÃO grava (nem auditoria de escrita, nem consolidação, nem linha); se algum passo gravar, isole.
- Pedido de ausência: backend/src/ferias/pedidos-ausencia.service.ts / .controller.ts / pedidos-regras (estados, PEDIDA, tipo FERIAS/FALTA/LICENCA etc.; campos; a espécie de licença/atestado é CIFRADA e há bloqueio-saude.ts: dado de saúde). A estimativa NÃO decifra espécie nem devolve nada de saúde; para pedido de licença, trate só tipo/datas (e documente o que o motor faz com categoria; se a categoria exigir decifrar a espécie, NÃO decifre: devolva aviso "reflexo de licença não estimado" e deltas vazios).
- Quem aprova hoje (papéis do controller do pedido) e como o papel/ator é lido (decorator @Papeis, ator do token). Escritorio do token, nunca do corpo; pedido de outro escritório = 404 (RLS + where).
- Rota: POST /ausencias/pedidos/:id/estimativa-reflexo. Se o módulo Férias não puder importar Folha sem ciclo, a rota fica no controller da Folha com o MESMO caminho (como o item 5 fez com /ponto/:vinculoId/visao-folha: veja como o controller da Folha usa prefixo próprio). Decida e documente.
- Competências tocadas pelo pedido (início..fim pode cruzar meses): uma entrada por competência. Competência FECHADA entra só como aviso 'mês fechado: ajuste por estorno' (sem deltas). Competência sem mestre de folha do vínculo = 422 'mestre de folha incompleto' (ou aviso por competência: siga o plano: 422 quando NENHUMA competência tem mestre; documente o caso misto). Competência ainda sem consolidação/linha: calcule com o que existe (a linha 'sem' é a base) e documente; se impossível, aviso.
- deltaDsrCentavos, deltaVtCentavos, deltaInssCentavos: diferença (com ausência menos sem ausência) de DSR, vale-transporte e INSS entre a linha calculada com a ausência hipotética e sem; diasAfetados = dias do pedido dentro da competência. Confira nos tipos da linha (LinhaCalculada/verbas) onde ficam DSR, VT e INSS; se o nome ou a unidade for diferente do plano, vale o código; documente.

## Review Focus (cada item vira teste)
- NUNCA grava: nenhuma linha/verba/consolidação/auditoria de escrita; só auditoria 'LEU' se o padrão do projeto exigir leitura de dado de folha (confira custos.service: grava LEU CompetenciaFolha; aqui grave no máximo uma LEU por chamada, e teste que não há outra escrita).
- NUNCA devolve salário, base de cálculo, verbas absolutas, INSS/IRRF absolutos nem dado de saúde: só os 3 deltas e diasAfetados e avisos de texto fixo.
- Papel: ADMIN e ANALISTA; outro papel = 403; sem FOLHA = 404; outro escritório = 404; pedido não PEDIDA (já aprovado/recusado/cancelado) = 409 ou 422 conforme o padrão do projeto; sem mestre = 422.
- Pedido que cruza dois meses: 2 competências; uma FECHADA e outra ABERTA: a FECHADA só aviso.
- Linhas iguais = deltas zero (ausência que não reflete); deltas de FALTA de 2 dias em salário 3.000,00 não positivos para DSR/VT.
- Falha legível (nunca 500) sem competência, sem mestre, sem consolidação.
- Limite: máximo de competências por pedido (ex.: 12) para o pedido de ausência muito longo; documente.
- Auditoria/PII: nenhum nome/CPF na resposta além do id; não logar valores.

## Task (plano aprovado)
### Task 2: Item 7, estimativa de reflexo antes de aprovar

**Files:**
- Create: `backend/src/folha/estimativa-reflexo.service.ts` (+ spec) e `backend/src/folha/regras/estimativa-reflexo.ts` (+ spec, regra pura)
- Modify: `backend/src/folha/calculo.service.ts` (`prepararLinha` ganha parâmetro opcional `ausenciaHipotetica?: AusenciaHipotetica` e um método público `estimarLinha`), `backend/src/ferias/pedidos-ausencia.controller.ts` (nova rota), módulos de Férias e Folha (injeção sem ciclo; se houver ciclo, a rota fica em `FolhaController` com o mesmo caminho)
- Test: `backend/test/folha-estimativa-reflexo.e2e-spec.ts`

**Interfaces:**
- Produces: `POST /ausencias/pedidos/:id/estimativa-reflexo` devolvendo `{ competencias: { ano: number; mes: number; diasAfetados: number; deltaDsrCentavos: number; deltaVtCentavos: number; deltaInssCentavos: number }[]; avisos: string[] }`; função pura `diferencaDeLinhas(com: LinhaCalculada, sem: LinhaCalculada): { deltaDsrCentavos: number; deltaVtCentavos: number; deltaInssCentavos: number }`.

- [ ] **Step 1: teste da regra pura**: duas linhas calculadas à mão (salário 3.000,00; 2 dias de falta a mais) dão `deltaDsrCentavos` e `deltaInssCentavos` esperados, escritos no teste com os valores da tabela 2026; linhas iguais dão zeros. FAIL.
- [ ] **Step 2: implementar** `diferencaDeLinhas` (puro).
- [ ] **Step 3: e2e**: pedido PEDIDA de 2 dias de falta devolve `competencias[0].diasAfetados === 2` e deltas **não positivos** para DSR/VT; sem mestre = 422 "mestre de folha incompleto"; pedido de outro escritório = 404; **nenhuma** linha de folha, consolidação ou auditoria de escrita é criada (só `LEU`).
- [ ] **Step 4: implementar** `EstimativaReflexoService`: lê o pedido, monta a ausência hipotética, calcula a linha com e sem ela (sem persistir) para cada competência tocada. Competência FECHADA entra só como aviso "mês fechado: ajuste por estorno".
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/estimativa-reflexo.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono (REGRA NOVA do dono, 2026-12-16)
Testes em UM fuso só (o da máquina) e SOMENTE dos arquivos que você criou ou alterou (unit e e2e). Como você MEXE em calculo.service.ts (motor): rode também o calculo.service.spec.ts e o e2e folha-calculo (são arquivos tocados indiretamente; sem outros vizinhos). nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; antes de cada lote pesado confira uptime e free -m (load > 3 ou memória < 2 GB: espere 30 s, até 5 tentativas). Jest --runInBand um arquivo por vez com sleep 3; build, lint e testes nunca juntos. e2e: folha-estimativa-reflexo.e2e-spec.ts, Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — use 55486 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32; DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com a URL do owner; jest --config ./test/jest-e2e.json). Remover o contêiner no fim e confirmar a porta sem listener. tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados. Clean Architecture/Clean Code/SOLID: regra em função pura em folha/regras/. 4 mutantes, um por vez, só o spec afetado (ex.: delta com sinal trocado; estimativa gravando; papel sem checagem; competência FECHADA com delta). NÃO commitar, NÃO mergear, NÃO pushar. Regressão obrigatória: calculo.service.spec e folha-calculo e2e inalterados e verdes (o parâmetro novo é opcional; sem ele, comportamento idêntico). Escreva .superpowers/sdd/conectores-7/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
