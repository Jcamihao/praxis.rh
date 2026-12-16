# Item 4 dos conectores: teto mensal de HE e pendência ao estourar (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-teto-he (a partir da develop). NÃO use nem mude nada em /home/caminhao/coding/praxis-wt-develop (outra sessão usa). Backend em backend/. backend/node_modules é link para o node_modules já instalado: prisma generate pode ser rodado (a mudança é só uma coluna nova, aditiva). Backend SÓ: nenhuma tela. Decisão do dono (aprovada 2026-12-16): criar campo novo tetoHeMensalMinutos, SEPARADO do limiteHeMensalMinutos (que continua sendo a faixa de 50%).

## Estado real do código (conferido)
MestreFolha.limiteHeMensalMinutos já existe, mas NÃO é teto: dividirHorasExtras (backend/src/folha/regras/consolidacao-ponto.ts) usa o valor como limite da faixa de 50% (o que passa vira 100%). Teto (máximo de HE no mês) não existe, nem pendência ao estourar. Padrão a copiar para a fonte de pendência: backend/src/lembretes/pendencias/fontes/fonte-mestre-incompleto.ts (e o registro em lembretes.module.ts e tipos.ts). O mestre e a consolidação: backend/src/folha/mestres.service.ts, mestre-dto.ts, competencias.service.ts (lerPeriodo monta ParametrosConsolidacao a partir do mestre), regras/entrada.ts (SnapshotConsolidado, CAMPOS_MINUTOS, snapshotZerado, snapshotValido, aplicarCorrecao).

## Review Focus (cada item vira teste)
- Vínculo sem mestre (teto ausente) não quebra a consolidação: usa o padrão (null) e segue.
- Corrigir lançamento (PATCH /folha/consolidacoes/:id) em snapshot ANTIGO, sem o campo novo, não invalida o que já foi gravado (ausente = 0).
- A pendência some sozinha quando o consolidado é refeito abaixo do teto (o motor resolve o que sai da coleta).
- Teto 0 é válido (nenhuma HE permitida) e conta tudo como excedente.

## Task (do plano aprovado)
### Task 1: Item 4, teto mensal de HE e pendência ao estourar

**Files:**
- Modify: `backend/prisma/schema.prisma` (MestreFolha: `tetoHeMensalMinutos Int?`) e nova migration `..._mestre_teto_he`
- Modify: `backend/src/folha/mestre-dto.ts` (opcional, inteiro 0..44640), `backend/src/folha/mestres.service.ts`
- Modify: `backend/src/folha/regras/entrada.ts` (`SnapshotConsolidado.minutosHeAcimaDoTeto: number`, em `CAMPOS_MINUTOS`, zero em `snapshotZerado`) e `backend/src/folha/regras/consolidacao-ponto.ts`
- Create: `backend/src/lembretes/pendencias/fontes/fonte-teto-he.ts` (+ `.spec.ts`); registrar em `lembretes.module.ts` e adicionar `'FOLHA_TETO_HE'` a `ORIGENS_PENDENCIA` em `tipos.ts`
- Test: `backend/src/folha/regras/consolidacao-ponto.spec.ts` e o e2e do mestre (achar o nome com `ls backend/test | grep folha`)

**Interfaces:**
- Produces: `ParametrosConsolidacao.tetoHeMensalMinutos: number | null`; `SnapshotConsolidado.minutosHeAcimaDoTeto`; função pura `excedenteDoTeto(totalExtrasMin: number, teto: number | null): number` em `consolidacao-ponto.ts`; origem `FOLHA_TETO_HE` com chave `TETOHE:<vinculoId>:<ano>-<mm>`.

- [ ] **Step 1: teste da regra pura**: em `consolidacao-ponto.spec.ts`, `excedenteDoTeto(600, 480)` vale 120, `(480, 480)` vale 0, `(900, null)` vale 0, `(0, 0)` vale 0. Run: `npx jest --runInBand src/folha/regras/consolidacao-ponto.spec.ts`. Expected: FAIL (função inexistente).
- [ ] **Step 2: implementar `excedenteDoTeto`** e ligar em `consolidarPonto`: `snapshot.minutosHeAcimaDoTeto = excedenteDoTeto(extras, parametros.tetoHeMensalMinutos)`. O total de HE pago **não muda**: a regra só conta (decisão 1).
- [ ] **Step 3: teste de snapshot antigo**: `snapshotValido` aceita snapshot gravado sem `minutosHeAcimaDoTeto` (ausente = 0) e `aplicarCorrecao` aceita o campo como editável.
- [ ] **Step 4: migration, DTO e serviço**: coluna nullable, sem default; e2e: PUT de mestre com `tetoHeMensalMinutos: 2400` devolve o valor; `-1` e `50000` dão 400.
- [ ] **Step 5: `FonteTetoHe`**: coleta os snapshots das competências ABERTA e CONSOLIDADA com `minutosHeAcimaDoTeto > 0` (só com FOLHA ligada; teto de 200 itens e `completa=false` acima, como em `FonteMestreIncompleto`); título via `tituloDaPendencia`. Spec: sem FOLHA = nenhum candidato; com excedente = 1; excedente zerado = nenhum.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/consolidacao-ponto.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono
nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; Jest --runInBand um arquivo por vez; build, lint e testes nunca juntos; e2e só dos arquivos tocados, Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — sugestão 55457 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32 (chave fraca é recusada); DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; aplicar migrations com prisma migrate deploy usando a URL do owner; jest --config ./test/jest-e2e.json). Remover tudo no fim e conferir porta sem listener. Testes de data em TZ=UTC, America/Sao_Paulo e Asia/Tokyo. Depois: npx tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados. Clean Architecture/Clean Code/SOLID: regra em função pura em folha/regras/. 3 mutantes, um por vez, só o spec afetado: (1) excedenteDoTeto trocando > por >=; (2) fonte sem o filtro de FOLHA ligada; (3) teto nulo tratado como 0. Registre mortos/sobreviventes. NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-4/relatorio.md curto: arquivos, números dos testes, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
