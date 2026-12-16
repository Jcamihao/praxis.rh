# Item 3 dos conectores: drill-down do holerite (FolhaVerba.origens) (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-verba-origens, criada a partir da develop ATUAL (4ef17e9): NÃO traz os itens 4, 5, 2, 1, 8b, 10, 11, 12 (ainda não mergeados; os itens 4, 2, 1 e 8b também mexem em backend/src/folha/regras/entrada.ts, consolidacao-ponto.ts e competencias.service.ts: mantenha SEU diff mínimo e localizado, sem reformatar nem reordenar; conflito é resolvido por mim depois). NÃO use praxis-wt-develop. Backend SÓ, nenhuma tela. backend/node_modules é link e o client Prisma gerado nele é de OUTRA branch: ANTES de rodar qualquer coisa rode npx prisma generate nesta branch (a coluna nova é aditiva).

## Estado real a conferir antes de codar
- FolhaVerba (schema.prisma ~785): codigo, evento, valor, base, tratamento Json; NENHUMA origem. O snapshot do consolidado guarda totais, não os dias. Veja calculo.service.ts (onde as verbas são gravadas: substituir/createMany), holerite-mapa.ts (como o holerite é montado e devolvido), regras/verbas.ts (CodigoVerba: HE50, HE100, DSR_HE, FERIAS etc.), entrada.ts (SnapshotConsolidado, snapshotValido/zerado, aplicarCorrecao, campos aditivos já usados como padrão: ausente = padrão em snapshot antigo; fora dos campos editáveis do PATCH).
- Migration: coluna origens JSONB NULL em FolhaVerba; GRANT por coluna NÃO é necessário se o app só faz INSERT/SELECT na tabela (confira os grants atuais de FolhaVerba na migration que a criou e reproduza o padrão exato; FolhaVerba é imutável depois de gravada? se o app já não atualiza verbas, mantenha). RLS intacta.
- diasComHe: lista de dias civis AAAA-MM-DD do período com hora extra (>0 min extras no dia), máximo 31 itens, ordenada, no snapshot (campo aditivo). Preencher em consolidacao-ponto.ts (puro). Snapshot antigo sem o campo = [].
- Outras fontes de origem por verba (plano): FERIAS => AUSENCIA com id da ausência; AFASTAMENTO se houver licença/afastamento (use o que já existir nas entradas, sem inventar; se uma verba depende de dados que o motor de verbas não recebe, devolva [] e documente). origensDaVerba é PURO e NÃO faz I/O.
- Holerite: cada verba devolve origens (lista; ausente/null no banco = []). Linha fechada ANTES da migration devolve origens: [] sem erro.

## Review Focus (cada item vira teste)
- O drill-down nunca expõe origem de outro vínculo ou de outro escritório: toda origem carrega o vinculoId DA LINHA (do mesmo escritório, RLS); ausência id só das ausências do próprio vínculo; nada de espécie de afastamento/CID/dado de saúde nas origens (só tipo/id/dia).
- origens ausente = lista vazia: holerite antigo legível; PATCH não edita diasComHe; snapshot antigo válido.
- Limite: máximo 31 dias em diasComHe; origens por verba limitadas (ex.: 100) para não inflar a resposta; ordem estável.
- DSR_HE/HE100: dias vêm do mesmo diasComHe? (HE100 só dos dias de folga/feriado? se o snapshot não separa, devolva os dias com HE para HE50, HE100 e DSR_HE e documente a limitação.)
- Quem vê origens: as mesmas rotas/papéis do holerite hoje (não ampliar acesso).
- Gravação: falha ao montar origens não derruba o cálculo? (decida: origens é informativo; erro de montagem = grava origens null e loga, nunca falha o cálculo da folha financeira).

## Task (plano aprovado)
### Task 3: Item 3, drill-down do holerite

**Files:**
- Modify: `backend/prisma/schema.prisma` (`FolhaVerba.origens Json?`) e migration `..._verba_origens`
- Create: `backend/src/folha/regras/origens-verba.ts` (+ spec)
- Modify: `backend/src/folha/regras/entrada.ts` (`SnapshotConsolidado.diasComHe: string[]`, máximo 31, ausente = `[]`) e `consolidacao-ponto.ts` (preencher), `backend/src/folha/calculo.service.ts` (gravar `origens` em `substituir`), `backend/src/folha/holerite-mapa.ts` (expor)
- Test: `origens-verba.spec.ts`, `backend/test/folha-origens.e2e-spec.ts`

**Interfaces:**
- Produces: `type OrigemVerba = { tipo: 'PONTO_DIA' | 'AUSENCIA' | 'AFASTAMENTO'; vinculoId: string; dia?: string; id?: string }`; `origensDaVerba(codigo: CodigoVerba, snapshot: SnapshotConsolidado, ausencias: readonly { id: string; inicio: string; fim: string }[], vinculoId: string): OrigemVerba[]`; o holerite devolve `origens` por verba (lista vazia quando ausente).

- [ ] **Step 1: teste**: `HE50` com `diasComHe: ['2026-11-03','2026-11-04']` devolve duas origens `PONTO_DIA` com `dia` e `vinculoId`; `FERIAS` com uma ausência devolve `AUSENCIA` com `id`; `SALARIO_BASE` devolve `[]`; verba sem regra devolve `[]`. FAIL.
- [ ] **Step 2: implementar** `origensDaVerba` (puro) e `diasComHe` no consolidado; snapshot antigo sem o campo vale `[]`.
- [ ] **Step 3: e2e**: calcular uma competência com HE e conferir `origens` no holerite; holerite de linha fechada antes da migration devolve `origens: []` (sem erro).
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/origens-verba.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono (REGRA NOVA do dono, 2026-12-16)
Testes em UM fuso só (o da máquina) e SOMENTE dos arquivos que você criou ou alterou (unit e e2e); NÃO rode e2e vizinhos nem suíte inteira; não rode UTC/Tóquio. EXCEÇÃO sensata: o calculo.service.spec e o spec do holerite existentes se você tocar nesses arquivos (são os tocados). nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; antes de cada lote pesado confira free -m e uptime (load > 3 ou memória disponível < 2 GB: espere 30 s, até 5 tentativas; a carga às vezes vem de outros processos do dono). Jest --runInBand um arquivo por vez com sleep 3; build, lint e testes nunca juntos. e2e: folha-origens.e2e-spec.ts (+ o e2e de folha/holerite existente SE você o alterar; serial folha-rls SE tocar em grants), Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — use 55482 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32; DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com a URL do owner; jest --config ./test/jest-e2e.json). Remover o contêiner no fim e confirmar a porta sem listener. tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados (não rode prisma format no schema inteiro). Clean Architecture/Clean Code/SOLID: regra em função pura em folha/regras/. 3 mutantes, um por vez, só o spec afetado (ex.: origem de outro vínculo; diasComHe sem limite de 31; HE50 sem dias). NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-3/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
