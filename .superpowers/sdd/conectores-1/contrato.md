# Item 1 dos conectores: destino das horas (compensadas, a pagar, excedentes) (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-conectores, branch feat/folha-destino-horas (criada a partir de feat/folha-ajuste-tardio, que já traz os itens 4, 5 e 2, ainda não mergeados na develop). NÃO use praxis-wt-develop. Backend SÓ, nenhuma tela. backend/node_modules é link; prisma generate permitido (coluna aditiva). Decisão do dono (aprovada 2026-12-16): horas excedentes pagas por padrão; banco de horas só com MestreFolha.usaBancoDeHoras Boolean @default(false). Prazo legal de compensação NÃO entra (contador).

## Estado real a conferir antes de codar
- consolidacao-ponto.ts já tem dividirHorasExtras (faixa de 50%/100% por limiteHeMensalMinutos), excedenteDoTeto (item 4) e o saldo do banco (procure bancoHorasMinutos e como o Ponto o calcula: saldo positivo = crédito do funcionário? negativo = deve horas?). Defina e DOCUMENTE no relatório o sentido do saldo e como a compensação usa: compensadasMin = quanto das HE do mês é abatido do saldo NEGATIVO (horas devidas) do banco; aPagarMin = HE restantes limitadas ao teto; excedentesMin = HE restantes acima do teto (teto nulo = sem excedente). Sem usaBancoDeHoras: compensadas = 0.
- Invariante: compensadasMin + aPagarMin + excedentesMin === totalExtrasMin SEMPRE (nenhum minuto some, nenhum cria). minutosHe50/100 e o total pago NÃO mudam (a folha segue igual até o dono pedir): regressão dos specs de calculo.service e motor-* sem alterar nada neles.
- Snapshot: campos novos horasCompensadasMinutos e horasExcedentesMinutos entram como minutosHeAcimaDoTeto entrou (item 4): ausente = 0 em snapshot antigo; fora dos campos editáveis do PATCH (veja entrada.ts: CAMPOS_MINUTOS, snapshotZerado, snapshotValido, aplicarCorrecao e o spec). Não duplique minutosHeAcimaDoTeto: se horasExcedentesMinutos == minutosHeAcimaDoTeto no caso sem banco, mantenha os dois e documente a relação (o primeiro considera o banco).
- MestreFolha.usaBancoDeHoras: DTO (boolean, opcional, default false), mestres.service (PUT grava, GET devolve), auditoria do PUT inteiro como hoje, GRANT UPDATE por coluna na migration (padrão do repo) e atualização da lista de colunas do teste de grants em test/folha-rls.e2e-spec.ts (rode com a config serial test/jest-e2e-serial.json: foi a falha que escapou no item 4).
- Contratos do Ponto: a leitura do saldo de banco já existe no ponto (consolidacao). Reuse; não recalcule diferente.

## Review Focus (cada item vira teste)
- Propriedade da invariante com 100 casos gerados (inclua extras 0, teto 0, teto null, saldo 0, saldo negativo maior que as extras, saldo positivo).
- Teto 0 com banco: tudo que não compensa vira excedente.
- Mestre ausente (sem registro): usaBanco false, teto null, sem 500.
- PUT do mestre sem o campo mantém o valor atual; com null é recusado ou tratado como false conforme o padrão do DTO (documente).
- Compensação nunca excede as HE do mês nem o saldo devido (sem negativo).
- Consolidar com PONTO desligado: campos 0.

## Task (plano aprovado)
### Task 4: Item 1, destino das horas (compensadas, a pagar, excedentes)

**Files:**
- Modify: `backend/prisma/schema.prisma` (`MestreFolha.usaBancoDeHoras Boolean @default(false)`) e migration `..._mestre_banco`
- Create: `backend/src/folha/regras/destino-horas.ts` (+ spec): `destinoDasHoras(entrada): { compensadasMin: number; aPagarMin: number; excedentesMin: number }`
- Modify: `entrada.ts` (`horasCompensadasMinutos`, `horasExcedentesMinutos`), `consolidacao-ponto.ts`, `mestre-dto.ts`, `mestres.service.ts`
- Test: `destino-horas.spec.ts` e o e2e do mestre

**Interfaces:**
- Consumes: `excedenteDoTeto` (Task 1), `minutosHe50/100`, `bancoHorasMinutos`.
- Produces: invariante `compensadasMin + aPagarMin + excedentesMin === totalExtrasMin` (nenhum minuto some).

- [ ] **Step 1: testes da regra pura**: sem banco, `{ extras: 600, teto: 480, usaBanco: false }` devolve `{ 0, 480, 120 }`; com banco e saldo negativo de 200 compensa até 200 e paga o resto limitado ao teto; teto nulo: `excedentes = 0`; propriedade: a soma das três faixas é sempre `extras` (100 casos gerados). FAIL.
- [ ] **Step 2: implementar** `destinoDasHoras` (puro, sem I/O). Só começa com as decisões 1 e 2 respondidas.
- [ ] **Step 3: ligar no consolidado**: os campos novos entram no snapshot; `minutosHe50/100` **não mudam** (o cálculo da folha segue igual até o dono pedir). Regressão: os specs de `calculo.service` e `motor-*` continuam verdes sem alteração.
- [ ] **Step 4: e2e**: mestre com `usaBancoDeHoras: true` consolida com `horasCompensadasMinutos > 0`; sem a flag = 0.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/destino-horas.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono
nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; Jest --runInBand um arquivo por vez; build, lint e testes nunca juntos; e2e dos arquivos tocados + folha-mestres + folha-consolidacao + folha-teto-he + folha-visao + o serial folha-rls, Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre com ss -ltn — sugestão 55464 —, NUNCA tocar praxis-rh-dp na 5438 nem lixofortaleza-*; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32; DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com URL do owner; jest --config ./test/jest-e2e.json, e jest-e2e-serial.json para *-rls). Remover tudo no fim e conferir porta sem listener. Datas em UTC, America/Sao_Paulo, Asia/Tokyo. tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados (NÃO rode prisma format no schema inteiro). Clean Architecture/Clean Code/SOLID: regra pura em folha/regras/. 3 mutantes, um por vez, só o spec afetado (ex.: compensação ignora o saldo; excedente usa >= ; soma sem a faixa de compensadas); registre mortos/sobreviventes/equivalentes. NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-1/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
