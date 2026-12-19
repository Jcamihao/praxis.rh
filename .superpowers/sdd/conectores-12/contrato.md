# Item 12 dos conectores: custo e indicadores no Início (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-custo-inicio, criada a partir da develop ATUAL (4ef17e9): NÃO traz os itens 4, 5, 2, 1, 8b, 10, 11 (ainda não mergeados; os itens 10 e 11 também mexem em backend/src/inicio/inicio.service.ts e inicio.module.ts: mantenha SEU diff mínimo e localizado, conflito é resolvido por mim depois). NÃO use praxis-wt-develop. Backend SÓ, nenhuma tela. backend/node_modules é link e o client Prisma gerado nele é de OUTRA branch: ANTES de rodar qualquer coisa rode npx prisma generate nesta branch. Sem migration nem tabela nova. Dinheiro em centavos inteiros.

## Decisão do dono (aprovada 2026-12-16)
Só ADMIN vê dinheiro no Início; ANALISTA recebe custo: null. Sem FOLHA ligada, custo: null.

## Estado real a conferir antes de codar
- folha/custos.service.ts já entrega o custo ANUAL da empresa (folhas FECHADAS, FGTS, CPP, RAT): leia, reaproveite o que servir, não duplique cálculo. Códigos de verba de HE: HE50, HE100, DSR_HE (folha/regras/verbas.ts); folha/regras/valores.ts tem arredondarFracao. Snapshot do consolidado guarda faltas e dias úteis (entrada.ts SnapshotConsolidado; campos: veja faltasInjustificadas/faltas e diasUteis exatos). Última competência CALCULADA ou FECHADA da empresa (estados ABERTA, CONSOLIDADA, CALCULADA, FECHADA); FolhaVerba guarda codigo, valor (veja o nome exato da coluna e a unidade: centavos).
- Papel do ator: veja como outros serviços/controllers leem o papel (decorator @Papeis e o objeto Ator/ator.papel): o filtro por papel acontece no SERVIÇO que monta o JSON (ANALISTA = custo null sem NEM CONSULTAR as tabelas de custo: mock sem chamadas), não só no controller; o papel vem do token (Ator), nunca do corpo.
- InicioService.inicio hoje conhece PONTO e FERIAS (e na develop NÃO tem folha); campo extra no JSON não pode quebrar os testes existentes do Início nem o front atual.
- Escopo do 'custo' do Início: UMA estrutura para o escritório todo ou por empresa? Siga o plano: custo: { competencia: { ano, mes }, heCentavos, absenteismoBps, rotatividade12mBps } | null (agregado do escritório: soma de todas as empresas com competência CALCULADA/FECHADA mais recente; documente como escolheu a competência quando as empresas têm competências diferentes: recomendo a competência mais recente que tenha ao menos uma empresa e somar só as empresas nela; se nenhuma empresa tem competência: custo com competência null? defina: devolva null).
- Rotatividade 12 meses: desligamentos = Vinculo.dataDesligamento nos últimos 12 meses (data civil America/Sao_Paulo); ativosInicio = vínculos ativos 12 meses atrás (admitidos até então e não desligados até então); ativosFim = ativos hoje; média dos ativos = (início + fim)/2; null se média 0.

## Review Focus (cada item vira teste)
- Divisões por zero: empresa sem nenhuma competência fechada/calculada, sem vínculos, sem dias úteis: indicador null, nunca NaN/Infinity; heCentavos 0.
- ANALISTA: custo null E nenhuma consulta de custo/indicadores (mock sem chamadas); ADMIN vê; sem FOLHA: null para os dois, sem consultar.
- Nunca devolver salário individual nem verba por pessoa: só agregados da empresa/escritório (a rota é do Início, que o ANALISTA também acessa: o dado financeiro não pode vazar por outro campo).
- Arredondamento: inteiros em bps; absenteismoBps(22, 220, 10) = 100; rotatividade12mBps(6, 40, 50) = 1333; usar arredondarFracao.
- Isolamento por escritório (RLS), competência de outro escritório não entra; limite de empresas (como o resumo do item 10: até 50? defina e documente, sem N+1: consultas agregadas).
- Desligado no limite dos 12 meses (exatamente 12 meses atrás) e admitido depois do início: regra de borda documentada e testada.

## Task (plano aprovado)
### Task 2: Item 12, custo e indicadores no Início

**Files:**
- Create: `backend/src/folha/indicadores-folha.service.ts` (+ spec) e `backend/src/folha/regras/indicadores.ts` (+ spec, regras puras)
- Modify: `backend/src/inicio/inicio.service.ts` (campo `custo`), `backend/src/inicio/inicio.module.ts`
- Test: `backend/src/folha/regras/indicadores.spec.ts`, `backend/test/inicio-custo.e2e-spec.ts`

**Interfaces:**
- Produces: `heDoMesCentavos(verbas: { codigo: string; valor: number }[]): number` (soma `HE50`, `HE100` e `DSR_HE`); `absenteismoBps(faltas: number, diasUteis: number, vinculos: number): number | null` (null se o divisor é 0); `rotatividade12mBps(desligados: number, ativosInicio: number, ativosFim: number): number | null` (média dos ativos; null se 0); `GET /inicio` ganha `custo: { competencia: { ano: number; mes: number }; heCentavos: number; absenteismoBps: number | null; rotatividade12mBps: number | null } | null` (null sem FOLHA ou para ANALISTA).

- [ ] **Step 1: testes puros**: `heDoMesCentavos([{codigo:'HE50',valor:1000},{codigo:'HE100',valor:500},{codigo:'SALARIO_BASE',valor:90000}])` = 1500; `absenteismoBps(22, 220, 10)` = 100 (22 faltas em 2.200 dias úteis = 1%); `absenteismoBps(1, 0, 0)` = null; `rotatividade12mBps(6, 40, 50)` = 1333 (6/45); `rotatividade12mBps(1, 0, 0)` = null. FAIL.
- [ ] **Step 2: implementar** as 3 funções puras (inteiros em bps, arredondamento por `arredondarFracao` de `valores.ts`).
- [ ] **Step 3: serviço**: usa a última competência CALCULADA ou FECHADA; faltas e dias úteis vêm do snapshot; desligamentos vêm de `Vinculo.dataDesligamento` nos últimos 12 meses. Spec com 2 empresas e uma sem competência.
- [ ] **Step 4: e2e**: ADMIN vê `custo`; ANALISTA recebe `custo: null`; sem FOLHA `custo: null`.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/indicadores.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono (REGRA NOVA do dono, 2026-12-16)
Testes em UM fuso só (o da máquina) e SOMENTE dos arquivos que você criou ou alterou (unit e e2e); NÃO rode e2e vizinhos nem suíte inteira; não rode UTC/Tóquio. nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; antes de cada lote pesado confira free -m e uptime (load > 3 ou memória disponível < 2 GB: espere 30 s, até 5 tentativas; a carga da máquina às vezes vem de outros processos do dono: se não baixar, pare e diga no relatório). Jest --runInBand um arquivo por vez com sleep 3; build, lint e testes nunca juntos. e2e: inicio-custo.e2e-spec.ts, Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — use 55479 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32; DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com a URL do owner; jest --config ./test/jest-e2e.json). Remover o contêiner no fim e confirmar a porta sem listener. tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados. Clean Architecture/Clean Code/SOLID: regra em função pura em folha/regras/. 3 mutantes, um por vez, só o spec afetado (ex.: ANALISTA vê custo; média dos ativos trocada por ativosFim; HE sem DSR_HE). NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-12/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
