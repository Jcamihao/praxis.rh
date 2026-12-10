# Folha de Pagamento — Fase A (motor e fechamento) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O módulo `FOLHA` calcula a folha mensal CLT de uma Empresa-Cliente (consolidação do Ponto → cálculo com tabelas 2026 → holerite JSON/PDF → fechamento imutável), mais 13º, rescisão simulada e exportação canônica — sem nunca movimentar dinheiro.

**Architecture:** Módulo no monolito NestJS (`backend/src/folha/`) com núcleo de cálculo em TypeScript puro (`src/folha/regras/`, sem Prisma/Nest/`Date`), aplicação orquestrando por portas, e persistência/PDF como adaptadores. Tabelas legais e convenções são dado versionado; competência é máquina de estados `ABERTA → CONSOLIDADA → CALCULADA → FECHADA`.

**Tech Stack:** NestJS + Prisma + Postgres (RLS + grants por coluna), jest, PDF gerado à mão (sem dependência nova), Angular inalterado nesta fase.

**Spec:** `docs/superpowers/specs/2026-12-07-folha-backend-design.md` (aprovada pelo dono em 2026-12-07).

**Estado na develop (reconciliado em 2026-12-09):** tasks 1–7 integradas (task 7 no merge `8370eb7`, revisão em `docs/REVISAO-FOLHA-TASK7.md`); task 8 integrada no merge `a66c95e` (revisão em `docs/REVISAO-FOLHA-TASK8.md` — mutantes 20/20); task 9 integrada no merge `82a7d51` (regras puras em CONTRATO-FOLHA 10-C, a validar com contador; rotas são da task 13); task 10 integrada no merge `97d9ce2` (CONTRATO-FOLHA 10-E; linhas, verbas, adiantamentos e o bloqueio de pendências); task 11 integrada (fechar/reabrir, FECHADA imutável, bloqueio de líquido negativo — seção 9 do contrato; merge aprovado pelo dono em 2026-12-10); task 13 integrada (rotas de 13º/rescisão/custo em CONTRATO-FOLHA 10-F, e2e `folha-rescisao`; mesma aprovação); task 15 pronta na branch `feat/folha-task15-fechamento` (portão do módulo em `test/folha.e2e-spec.ts`, RLS serial em `test/folha-rls.e2e-spec.ts`, guarda sem-dinheiro em `test/folha-sem-dinheiro.e2e-spec.ts`, contrato em CONTRATO-FOLHA 10-G; merge só com aprovação do dono); da task 12 está na develop só a parte pura do holerite (CONTRATO-FOLHA 10-D — rota e e2e dependem das linhas, que agora existem). Os checkboxes abaixo não foram marcados pelas sessões executoras; guiar-se por este bloco. Pendências conhecidas: validação com contador das regras de CONTRATO-FOLHA 10-B (pensão no IRRF) e 10-C (avos, multa FGTS, aviso na base do FGTS); decisões do dono sobre VT/benefício e periculosidade em afastamento e faltas do aquisitivo em dias corridos.

## Global Constraints

- Dinheiro é **inteiro em centavos** (`type Centavos = number`); arredonda-se **uma vez por verba**, half-up (`arredondar` de `regras/valores.ts`). Nunca `toFixed` no domínio.
- Datas em `America/Sao_Paulo` como no resto do app (padrão `comum/datas.ts`); competência é `{ ano: number; mes: number }` (`AAAA-MM` na API).
- Toda tabela lida pelo motor recebe `escritorioId` em toda consulta Prisma; RLS + `GRANT` no padrão das migrations existentes (olhar `20261206110000_ausencia`).
- Criptografia própria: `criptografia.cifrar(escritorioId, texto, aadDe(tabela, coluna, id, escritorioId))` — salário (por vigência), dependentes, pensão e banco/agência/conta cifrados no service, nunca em log.
- Erros no padrão: 400 formato (DTO), 422 regra de negócio (`UnprocessableEntityException`, texto fixo sem eco de dado), 404 genérico entre escritórios, módulo desligado 403 via `@RequerModulo('FOLHA')`.
- Auditoria: reusar ACOES existentes (`CRIOU`, `ALTEROU`, `LEU`, `REGISTROU`, `CONCLUIU` = fechar, `REABRIU`, `EXPOROU`); adicionar os RECURSOS novos na task que os introduz.
- **Nenhum artefato de pagamento** em lugar nenhum: sem PIX, código de barras ou QR gerados pelo app (task 15 tem teste que garante).
- Migration nova: timestamp maior que `20261210100000` (a última atual); dados semeadores são `INSERT` na própria migration (padrão do repo — não há `prisma/seed.ts`).
- Testes na máquina fraca: jest `--runInBand` um arquivo por vez, prefixo `nice -n 19 ionice -c3 taskset -c 0,1`; e2e com postgres descartável na 5437 (receita no `docs/HANDOFF.md`). **Sem mutantes** (decisão do dono).
- Git: branch do `develop`, commit como `João Marcos Cabral <johnmarcus3210@gmail.com>` via `git -c`, merge `--no-ff`, sem trailers; um commit por task no mínimo.
- Contrato: `docs/CONTRATO-FOLHA.md` nasce na task 3 e é atualizado por toda task que muda endpoint ou regra de resposta.

## Review Focus

Classes de entrada que nenhum teste isolado de tarefa cobre e que mais provavelmente doem:

1. **Competência em ano sem tabela** → erro explícito `sem tabela para a competencia`, nunca cálculo silencioso. (teste na task 2, reforçado no e2e da 15)
2. **Salário com vigência no meio da competência** (aumento em 15/03) → salário-base cindido por dias, cada parte na sua base. (teste na task 6)
3. **Sobreposição de faltas, férias e afastamento nos mesmos dias** → precedência afastamento > férias > falta; nenhum dia pago/deduzido duas vezes. (teste na task 8)
4. **Continuidade nas bordas de faixa** INSS/IRRF → com as constantes oficiais arredondadas a centavo, o recuo máximo numa borda é 1 centavo (degrau real da Portaria, reproduzido pela folha de todo país); saltos maiores são bug. (property tests na task 2, verde)
5. **Competência FECHADA imutável** → qualquer escrita depois de fechar dá 409/422; só `REABRIR` com motivo reabre, com auditoria. (teste na task 11)

---

### Task 1: Flag `FOLHA` e esqueleto do módulo

**Files:**
- Modify: `backend/src/modulos/modulos.service.ts` (`MODULOS`, `DEPENDE_DE`)
- Create: `backend/prisma/migrations/20261211000000_modulo_folha/migration.sql` (CHECK de `ModuloEscritorio.modulo` + UPDATE do CHECK antigo)
- Create: `backend/src/folha/folha.module.ts`, `backend/src/folha/folha.controller.ts` (controller vazio com uma rota `GET /folha/health`)
- Modify: `backend/src/app.module.ts` (importar `FolhaModule`)
- Test: `backend/src/modulos/modulos.service.spec.ts` (atualizar), `backend/test/folha-modulo.e2e-spec.ts`

**Interfaces:**
- Produces: `MODULOS` inclui `'FOLHA'`; `DEPENDE_DE.FOLHA = 'PESSOAS'`; `FolhaModule` registrado; todas as rotas `/folha/*` sob `@RequerModulo('FOLHA')` no controller (padrão `ponto.controller.ts`).

- [ ] **Step 1: Testes que falham** — em `modulos.service.spec.ts`: `ligar FOLHA exige PESSOAS ligado` (ConflictException com texto `${modulo} exige ${dependencia} ligado`) e `ligar FOLHA com PESSOAS ativo passa`. Em `test/folha-modulo.e2e-spec.ts` (fixtures de `auth-fixtures.ts` + `exigir-banco.ts`): escritório novo **não** ganha FOLHA (`MODULOS_NA_CRIACAO` inalterado); `GET /folha/health` → 403 com flag desligada; ADMIN liga FOLHA via `POST /modulos` (endpoint existente) e a rota responde 200.
- [ ] **Step 2:** Rodar `npx jest --runInBand src/modulos` (unit) e o e2e → FAIL.
- [ ] **Step 3:** Adicionar `'FOLHA'` a `MODULOS` e `FOLHA: 'PESSOAS'` a `DEPENDE_DE`; migration troca o CHECK de `ModuloEscritorio.modulo` incluindo `'FOLHA'`; criar module/controller/health e registrar no `app.module.ts`.
- [ ] **Step 4:** Rodar de novo → PASS (unit `src/modulos` + `src/configurar-app.spec.ts`; e2e com banco descartável na 5437).
- [ ] **Step 5:** Commit `feat(folha): flag FOLHA no registro de modulos e esqueleto do modulo`.

### Task 2: Tabelas legais como dado + resolutores INSS/IRRF

**Files:**
- Modify: `backend/prisma/schema.prisma` (models `TabelaLegal`, `FaixaTabela`)
- Create: `backend/prisma/migrations/20261211010000_tabelas_legais/migration.sql` (tabelas + RLS/grants + INSERTs do seed 2026)
- Create: `backend/src/folha/regras/valores.ts`, `backend/src/folha/regras/tabelas.ts`
- Create: `backend/src/folha/tabelas-folha.service.ts` (lê do banco, devolve objeto de domínio resolvido pela competência)
- Test: `backend/src/folha/regras/tabelas.spec.ts`, `backend/src/folha/tabelas-folha.service.spec.ts`

**Interfaces:**
- Produces: `type Centavos = number`; `function arredondar(valorEmCentavosComFração: number): Centavos` (half-up); `type Faixa = { ate: Centavos | null; aliquotaBps: number; deducao: Centavos }`; `type TabelaInss = { de: string; ate: string | null; teto: Centavos; faixas: Faixa[] }`; `type TabelaIrrf = { de: string; ate: string | null; faixas: Faixa[]; deducaoPorDependente: Centavos; descontoSimplificado: Centavos; redutor: { zeraAteRendimento: Centavos; limiteCredito: Centavos; corteRendimento: Centavos; constante: Centavos; fatorPorMilhao: number } | null }` (implementado e verde); `function inssDe(base: Centavos, t: TabelaInss): Centavos`; `function irrfDe(entrada: { rendimentoTributavel: Centavos; deducoesLegais: Centavos }, t: TabelaIrrf): Centavos` — o redutor da Lei 15.270 conta sobre o RENDIMENTO (não a base), e a fonte pagadora compara dedução legal × desconto simplificado dentro do resolutor; `function salarioFamiliaDe(remuneracao, dependentesElegiveis, {teto, valor}): Centavos`; `TabelasFolhaService.resolver(tx, competencia): Promise<TabelasResolvidas>` (`{ inss, irrf, salarioMinimo, salarioFamilia }`) — lança `Error('sem tabela para a competencia')` se faltar qualquer uma ou se a competência cair fora das vigências.
- Models: `TabelaLegal { id (legível, ex. 'tabelalegal-inss-2026'), escritorioId? (nacional = null), tipo INSS|IRRF_MENSAL|SALARIO_FAMILIA|MINIMO, de @db.Date, ate @db.Date?, parametros Json? (teto/valor/redutor/... tipados no service) }` + `FaixaTabela { id, tabelaId, ordem, ateCentavos Int? (null = sem topo), aliquotaBps, deducaoCentavos }`. **Vigências fail-closed:** o seed semeia `ate = 31/12/2026`; ano sem tabela é erro, nunca tabela herdada do ano anterior (implementado; o plano original deixou `ate` null e o teste de 2027 pegou).

- [ ] **Step 1: Golden tests que falham** em `regras/tabelas.spec.ts` com tabela sintética **e** com os valores 2026: `inssDe(162_100) = 12_158` (1.621,00×7,5%); `inssDe(290_284) = 23_694`; `inssDe(290_285) = 23_694` (continuidade na borda); `inssDe(300_000) = 24_860`; `inssDe(847_555) = 98_809`; `inssDe(1_000_000) = 98_809` (teto); `irrfDe` com redutor sintético: base até `zerarAte` → 0; acima de `reduzAte` → imposto cheio da faixa; no meio → redução linear decrescente arredondada uma vez. Mais um property test (100 bases de 0 a 10.000.000 geradas deterministicamente): `inssDe` monotônico não-decrescente e ≤ `inssDe(teto)`.
- [ ] **Step 2:** Rodar `npx jest --runInBand src/folha/regras/tabelas` → FAIL.
- [ ] **Step 3:** Implementar `valores.ts` e `tabelas.ts` (funções puras; faixa por `ate` crescente; redutor = `imposto × (reduzAte − base) / (reduzAte − zerarAte)` limitado a [0, imposto]).
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Models + migration com RLS/grants no padrão da ausência **e seed INSS 2026** (Portaria MPS/MF 13/2026): mínimo R$ 1.621,00; teto R$ 8.475,55; faixas 7,5% até 1.621,00; 9% até 2.902,84 (ded. 24,32); 12% até 4.354,27 (ded. 111,40); 14% até 8.475,55 (ded. 198,49). **Seed IRRF 2026 transcrito da publicação oficial da RFB no dia da task** (progressiva com isento até 2.428,80 + deduções por dependente + parâmetros do redutor da Lei 15.270/2025: zera até 5.000,00, redução decrescente até 7.350,00) — fonte e data citados em comentário na migration; proibido copiar de fonte secundária. Salário-família e mínimo 2026 na mesma leva.
- [ ] **Step 6:** `tabelas-folha.service.ts` + teste: resolve competência 2026-03 do banco real (e2e da 5437 ou mock do `tx`); competência `2027-01` lança `sem tabela para a competencia` (Review Focus 1).
- [ ] **Step 7:** Gates (`npx tsc --noEmit`, eslint nos arquivos) + commit `feat(folha): tabelas legais como dado com resolutor INSS/IRRF e seed 2026`.

### Task 3: Mestre de folha (cadastro do vínculo) com cifragem

**Files:**
- Modify: `backend/prisma/schema.prisma` (`MestreFolha`, `SalarioVigencia`, `DependenteFolha`)
- Create: `backend/prisma/migrations/20261211020000_mestre_folha/migration.sql`
- Create: `backend/src/folha/mestres.service.ts`, `backend/src/folha/mestres.controller.ts`, `backend/src/folha/mestre-dto.ts`
- Modify: `backend/src/auditoria/auditoria.service.ts` (RECURSOS += `MestreFolha`)
- Create: `docs/CONTRATO-FOLHA.md`; Test: `backend/src/folha/mestres.service.spec.ts`, `backend/test/folha-mestres.e2e-spec.ts`

**Interfaces:**
- Consumes: flag/guarda da task 1; `CriptografiaService`, `AuditoriaService`, `TenantPrismaService` como em `pessoas.service.ts`.
- Produces: `MestresService.obter(tx, ator, vinculoId): Promise<MestrePublico>` e `MestresService.gravar(tx, ator, vinculoId, dto): Promise<MestrePublico>`; `MestresService.salarioNaCompetencia(tx, escritorioId, vinculoId, competencia): Promise<Centavos>` (vigência vigente na competência; sem vigência → 422 `vinculo sem salario na competencia`). `MestrePublico` devolve **valores decifrados só para o papel ADMIN/ANALISTA** e nunca CPF de dependente em lista — campo `cpf` mascarado (`***.XXX.XXX-**`) exceto no `obter` individual com auditoria `LEU`.
- Models: `MestreFolha { id, escritorioId, vinculoId @unique(+escritorioId), cbo String, sindicato String?, minutosMensais Int @default(13200), adicionalHe50Bps Int @default(5000), adicionalHe100Bps Int @default(10000), adicionalNoturnoBps Int @default(2000), horaNoturnaMinutos Int @default(53), noturnoDas String @default('22:00'), noturnoAte String @default('05:00'), limiteHeMensalMinutos Int?, insalubridadeBps Int?, periculosidadeBps Int?, pencao Json? (cifrado: {tipo: PERCENTUAL|FIXO, valor}), dadosBancarios String? (cifrado JSON banco/agencia/conta — informativo), convenioFolhaId String? }`; `SalarioVigencia { id, mestreId, escritorioId, desde DateTime @db.Date, ate DateTime?, valorCifrado String }`; `DependenteFolha { id, mestreId, escritorioId, tipo (IRRF|SALARIO_FAMILIA), nomeCifrado String, cpfCifrado String, desde DateTime @db.Date, ate DateTime? }`.

- [ ] **Step 1: Testes que falham** (unit): gravar mestre cifra `valorCifrado`/`pencao`/`dadosBancarios`/dependentes (o valor no banco mock começa com `v1.`; AAD `aadDe('SalarioVigencia','valorCifrado',id,escritorioId)`); `salarioNaCompetencia` escolhe a vigência vigente; auditoria `CRIOU`/`ALTEROU`; e2e: PUT idempotente; leitura por outro escritório → 404; papel sem acesso → 403.
- [ ] **Step 2:** Rodar → FAIL. **Step 3:** Implementar (PUT grava salário novo como vigência nova com `ate` da anterior quando muda — histórico nunca sobrescrito).
- [ ] **Step 4:** Rodar → PASS + `ng build` inalterado. **Step 5:** Escrever `docs/CONTRATO-FOLHA.md` (endpoints, erros, papel, o que é cifrado) + commit `feat(folha): mestre de folha com salario por vigencia e cifragem`.

### Task 4: Convenções coletivas como parâmetros nomeados

**Files:**
- Modify: `backend/prisma/schema.prisma` (`ConvencaoFolha`)
- Create: `backend/prisma/migrations/20261211030000_convencao_folha/migration.sql`
- Create: `backend/src/folha/convencoes.service.ts`, `backend/src/folha/convencoes.controller.ts`, `backend/src/folha/regras/convencao.ts`
- Modify: auditoria RECURSOS += `ConvencaoFolha`; `docs/CONTRATO-FOLHA.md`
- Test: `backend/src/folha/regras/convencao.spec.ts`, `backend/src/folha/convencoes.service.spec.ts`

**Interfaces:**
- Produces: `type ParametrosConvencao = { adicionalHe50Bps?, adicionalHe100Bps?, adicionalNoturnoBps?, pisoSalarialCentavos?, limiteHeMensalMinutos?, diasAvisoPrevio? }` (todos opcionais); `ConvencaoSnapshot = { id, nome, de, ate, parametros: ParametrosConvencao }`; `function confrontar<T extends number>(legal: T, convencao: T | undefined): T` — escolhe o **mais benéfico ao empregado** (maior %/piso); para `limiteHeMensalMinutos`, maior limite. `ConvencoesService.resolver(tx, escritorioId, mestreId, competencia): Promise<ConvencaoSnapshot | null>`.
- Model: `ConvencaoFolha { id, escritorioId, empresaClienteId, nome, sindicato, de @db.Date, ate @db.Date?, parametros Json (validado no service contra ParametrosConvencao — chave desconhecida = 422), arquivoId String? (upload do texto, padrão do armazenamento do app) }`.

- [ ] **Step 1:** Testes que falham: `confrontar(5000, 6000) = 6000`, `confrontar(5000, undefined) = 5000`, piso: convence motor a subir salário-base? (não — piso vira **pendência/aviso** na linha, não alteração de cadastro: `avisos: ['abaixo do piso da convencao']` — decisão registrada aqui); DTO rejeita chave desconhecida.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS → **Step 5:** contrato + commit `feat(folha): convencoes coletivas como parametros com confrontacao`.

### Task 5: Competência + estados + consolidação do Ponto

**Files:**
- Modify: `backend/prisma/schema.prisma` (`CompetenciaFolha`, `ConsolidacaoVinculo`)
- Create: `backend/prisma/migrations/20261211040000_competencia_folha/migration.sql`
- Create: `backend/src/folha/competencias.service.ts`, `backend/src/folha/competencias.controller.ts`, `backend/src/folha/regras/entrada.ts`
- Modify: auditoria RECURSOS += `CompetenciaFolha`, `ConsolidacaoVinculo`; `docs/CONTRATO-FOLHA.md`
- Test: `backend/src/folha/competencias.service.spec.ts`, `backend/test/folha-consolidacao.e2e-spec.ts`

**Interfaces:**
- Consumes: `PontoLeitura` (`src/ponto/ponto-leitura.ts`) para ler o mês; `MestresService.salarioNaCompetencia` é só na hora de calcular, não aqui.
- Produces: `enum EstadoCompetencia { ABERTA, CONSOLIDADA, CALCULADA, FECHADA }`; `type SnapshotConsolidado = { vinculoId, horasTrabalhadasMinutos, minutosHe50, minutosHe100, minutosNoturnos, faltasInjustificadas: number, faltasComAtestado: number, atrasosMinutos, bancoHorasMinutos, dsrMinutos, diasUteisMes: number, diasUteisTrabalhados: number, ferias: { diasNoMes: number, abonoDeferido: boolean, ausenciasPeriodoAquisitivo: number } | null, afastamentos: { especie: string, inicio: string, fim: string | null }[] }`; `Competencias.service`: `abrir(tx, ator, empresaClienteId, competencia)`, `consolidar(tx, ator, competenciaId): Promise<ConsolidacaoResumo>` (só de ABERTA ou CONSOLIDADA → CONSOLIDADA), `corrigirLancamento(tx, ator, consolidacaoId, patch)` (só em CONSOLIDADA, auditoria `ALTEROU`), transições `calcular/fechar/reabrir` deixam hooks que as tasks 10/11 implementam.
- `GET /folha/competencias?empresaClienteId&ano`, `POST /folha/competencias` (abre mês), `POST /folha/competencias/:id/consolidar`, `PATCH /folha/consolidacoes/:id` — estados inválidos → 409 `transicao invalida`.
- Model: `CompetenciaFolha { id, escritorioId, empresaClienteId, ano Int, mes Int, estado enum, UNIQUE(empresaClienteId, ano, mes, escritorioId), consolidadaEm/fechadaEm DateTime?, motivoReabertura String? }`; `ConsolidacaoVinculo { id, competenciaId, vinculoId, UNIQUE(competenciaId, vinculoId), dados Json (SnapshotConsolidado validado), corrigidoEm DateTime? }`. Vínculos incluídos: ativos na competência ou desligados dentro dela; vínculo novo sem jornada no Ponto entra com snapshot zerado (linha existe para ser corrigida).

- **[Decisão do dono, 2026-12-07]** A consolidação persiste `pendencias` por vínculo e omite os campos ainda sem fonte confirmada (`dsrMinutos`, `ferias` com abono e `afastamentos` com espécie). A task 8 resolve fonte e regra, sem preencher dado ausente com valor presumido. A task 10 valida que todas as linhas estejam sem pendências antes de compor a folha.

- [ ] **Step 1:** Testes que falham: consolidar lê Ponto de 3 vínculos e grava snapshot por vínculo (mock do `PontoLeitura` devolvendo um dia com 2h de HE → `minutosHe100: 0, minutosHe50: 120` conforme os limites do mestre — a divisão 50/100 usa `limiteHeMensalMinutos` do mestre; sem limite, tudo HE50); consolidar 2× substitui o snapshot (estado CONSOLIDADA), auditoria `REGISTROU`; corrigir lançamento em COMPETÊNCIA CALCULADA → 409; e2e: empresa com Ponto desligado → consolidar erro 422 `ponto do periodo nao consolidavel`? NÃO — Ponto desligado: snapshot zerado é aceito com aviso (empresa pode não usar o módulo); testar os dois caminhos.
- [ ] **Step 2:** FAIL → **Step 3:** implementar (leitura em lote, sem N+1, padrão `ponto-leitura.ts`) → **Step 4:** PASS.
- [ ] **Step 5:** Contrato + commit `feat(folha): competencia com estados e consolidacao do ponto`.

### Task 6: Motor — proventos (salário por vigência, HE, DSR, noturno, adicionais)

**Files:**
- Create: `backend/src/folha/regras/verbas.ts`, `backend/src/folha/regras/motor.ts`
- Test: `backend/src/folha/regras/verbas.spec.ts`, `backend/src/folha/regras/motor-proventos.spec.ts`

**Interfaces:**
- Consumes: `regras/tabelas.ts`, `regras/convencao.ts`, `SnapshotConsolidado` (task 5).
- Produces: `type CodigoVerba = 'SALARIO_BASE'|'HE50'|'HE100'|'ADICIONAL_NOTURNO'|'INSALUBRIDADE'|'PERICULOSIDADE'|'DSR_HE'|'FERIAS'|'TERCO_FERIAS'|'ABONO_FERIAS'|'SALARIO_FAMILIA'|'AFASTAMENTO_EMPRESA'|'INDENIZADO'|'INSS'|'IRRF'|'PENSAO'|'FALTA'|'DSR_FALTA'|'VT'|'BENEFICIO'|'ADIANTAMENTO'|'ESTORNO_FOLHA'` (lista completa e final mora em `verbas.ts`) com `type Tratamento = { tributavelInss: boolean; tributavelIrrf: boolean; baseFgts: boolean; indenizavel: boolean }` por código (ex.: `TERCO_FERIAS`: INSS sim/IRRF sim/base FGTS sim; `SALARIO_FAMILIA`: indenizável, nada tributa; `INDENIZADO`: indenizável).
- `type EntradaLinha = { competencia: { ano: number; mes: number }; consolidado: SnapshotConsolidado; calendario: CalendarioDaLinha; salarioVigente: VigenciaSalarial[]; mestre: MestreParametros; tabelas: TabelasResolvidas; convenio: ConvencaoSnapshot | null; adiantamentosCentavos: Centavos; dependentes: { tipo: 'IRRF' | 'SALARIO_FAMILIA' }[] }`. `CalendarioDaLinha` contém `diasUteisDaCompetencia`, `admissao` e `desligamento`. Cada `VigenciaSalarial` contém `valor`, `desde`, `ate` e `diasComVigor`.
- `type VerbaCalculada = { codigo: CodigoVerba; evento: 'PROVENTO' | 'DEDUCAO'; valor: Centavos; base?: Centavos }`; `type LinhaCalculada = { verbas: VerbaCalculada[]; baseInss: Centavos; baseIrrf: Centavos; baseFgts: Centavos; proventos: Centavos; deducoes: Centavos; liquido: Centavos; avisos: string[] }`.
- `function calcularProventos(e: EntradaProventos): VerbaCalculada[]`. `EntradaProventos` recebe `tabelas.salarioMinimo` e aceita o snapshot com pendências para rejeitá-lo. `avisosProventos` informa salário nominal abaixo do piso de convenção e não altera o salário.

- **Decisões 2026-12-07**. A fórmula do DSR sobre HE fica pendente de definição. O motor bloqueia cálculo completo com HE, mesmo com minutos de DSR preenchidos. A apuração isolada de HE50/HE100 é testável. A concorrência de insalubridade e periculosidade também bloqueia até definição da regra.
- A task 10 fornece as datas úteis do mês obtidas da escala e dos feriados, as datas do vínculo e as vigências salariais. O motor confere o denominador, recorta as datas ao vínculo e exige exatamente uma vigência salarial por dia útil aplicável. `diasComVigor` tem de coincidir com a contagem verificada. Noturno com salários nominais diferentes ou aumento convencional que cobre parte do período aplicável fica bloqueado sem rateio das marcações.
- O catálogo bloqueia consulta de tratamento para códigos cuja incidência depende das definições das tasks 8, 9 e 11.

- [ ] **Step 1:** Golden tests que falham (tabela sintética, relógio injetado): salário 5.000,00, 0 horas → verba única `SALARIO_BASE 500000`; **vigência no meio do mês** (3.000,00 por 10 dias úteis + 3.300,00 por 12 dias úteis de março de 2026 com 22 dias úteis — salário-base proporcional por dias úteis, Review Focus 2); HE: 800 min HE50 → `500000/220/60*1,5*800` arredondado uma vez; HE100 idem; noturno: 120 min noturnos com hora reduzida de 53min → minutos contam `120*60/53` para o valor e adicional de 20% sobre o horas noturnas; insalubridade 20% do salário **mínimo** da tabela (`20% × 162100 = 32420`) e periculosidade 30% do salário; confronto com convenção: adicionalHe50 6000 na convenção → HE50 usa 60%.
- [ ] **Step 2:** FAIL → **Step 3:** implementar catálogo e regras puras → **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(folha): motor de proventos com HE, DSR, noturno e adicionais`.

### Task 7: Motor — deduções (INSS/IRRF, faltas com reflexos, VT e teto 6%, adiantamento)

**Files:**
- Create: `backend/src/folha/regras/deducoes.ts`
- Test: `backend/src/folha/regras/deducoes.spec.ts`

**Interfaces:**
- Consumes: `calcularProventos` (task 6), `inssDe`/`irrfDe` (task 2), `SnapshotConsolidado`.
- Produces: `function calcularDeducoes(proventos: VerbaCalculada[], e: EntradaLinha): VerbaCalculada[]` e `function comporLinha(e: EntradaLinha): LinhaCalculada` (proventos + deduções, bases somadas por `Tratamento`, `liquido = proventos − deducoes`).
- Mestre ganha campos (migração `20261211050000_mestre_deducoes`): `vtValorCentavos String? (cifrado)`, `vtDescontoManual boolean @default(false)` (**obsoleto, 2026-12-09: o dono removeu o desconto manual de VT do escopo**), `beneficioValorCentavos String? (cifrado)` — **atualizar `MestreFolha` na task 3 já prevê isto? Não: adicionar aqui.**

- [ ] **Step 1:** Golden tests que falham, com os itens 3–5 da conversa: **falta injustificada** (1 falta: deduz `dia = salário/22 dias úteis... usar diasUteisMes do snapshot` + reflexo `DSR_FALTA` = 1/5 do dia em DSR variável; falta sem atestado **não** entra no abono de férias — já é campo do snapshot); **VT suspenso no dia de falta** e desconto limitado a 6% (`vtValor 100000, salário 500000 → desconto 30000`; com 4 faltas em 22 dias úteis: `30000 × (22−4)/22 = 24545`); **benefício coparticipativo** idem proporcional; **adiantamento** (item 5: verba `DEDUCAO ADIANTAMENTO 250000` sai só do líquido — base INSS/IRRF não muda); INSS sobre as tributáveis com o valor da task 2; IRRF com dependentes (`deducaoPorDependente × n` antes da faixa, redutor por último); salário-família quando base ≤ teto (`verba PROVENTO SALARIO_FAMILIA`, não dedução); pensão fixa ou % da líquida-de-INSS.
- [ ] **Step 2:** FAIL → **Step 3:** implementar (ordem fixa: faltas → base tributável → INSS → IRRF → dependentes/salário-família → pensão → benefícios → adiantamento) + migração dos campos cifrados → **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(folha): deducoes com reflexos de falta, teto de VT, suspensoes e adiantamento`.

### Task 8: Motor — férias com abono (1), cindimento INSS/maternidade (2) e sobreposições

**Files:**
- Create: `backend/src/folha/regras/ferias-calc.ts`, `backend/src/folha/regras/cindimento.ts`
- Test: `backend/src/folha/regras/ferias-calc.spec.ts`, `backend/src/folha/regras/cindimento.spec.ts`

**Interfaces:**
- Consumes: motor das tasks 6–7. Produces: `function verbasFerias(snapshot, salario: Centavos): VerbaCalculada[]` (FERIAS proporcional aos dias, TERCO_FERIAS = 1/3, ABONO_FERIAS quando `ausenciasPeriodoAquisitivo < 120` restabelece o terco cheio: com ≥120 ausências o terço é proporcional `(360−ausencias)/360` — a conta exata moram nos testes); `function cindirMes(afastamentos, diasUteisMes): { parteEmpresa: number, parteBeneficio: number, especies: Record<string, 'EMPRESA_ATE_15' | 'INSS_DEPOIS_15'> }[]` — 15 primeiros dias de auxílio-doença = empresa; do 16º = benefício (bloqueia salário, verba `AFASTAMENTO_EMPRESA` só na parte empresa); maternidade: 120 dias pagos pelo INSS com a empresa registrando o compensado (nenhum provento de salário nos dias cobertos).
- Resolver as fontes de DSR, abono e espécie de afastamento pendentes na task 5. Validar o resultado por vínculo e preservar a conferência dos campos sem fonte.
- Sobreposição (Review Focus 3): dias com afastamento não contam falta nem férias; dias de férias não contam falta; precedência testada.

- [ ] **Step 1:** Golden tests: mês todo de férias → `FERIAS` = salário cheio, `TERCO_FERIAS` = 1/3 arredondado uma vez, **abono** restabelecido com ausências 119 e proporcional com ausências 130; auxílio-doença de 25 dias: 15 dias empresa + 10 bloqueados, bases INSS separadas por parte; maternidade em mês com 10 dias de trabalho; falta no mesmo dia de afastamento → falta some, aviso registrado.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS → **Step 5:** commit `feat(folha): ferias com abono e cindimento de afastamento`.

### Task 9: Motor — 13º (accrual + parcelas) e rescisão com projeções

**Files:**
- Create: `backend/src/folha/regras/decimo.ts`, `backend/src/folha/regras/rescisao.ts`
- Test: `backend/src/folha/regras/decimo.spec.ts`, `backend/src/folha/regras/rescisao.spec.ts`

**Interfaces:**
- Produces: `function accruedDecimo(mesesComSalario: { mes: string; baseTributavel: Centavos }[]): { base: Centavos; avos: number }`; `function parcelasDecimo(base: Centavos, dependentes: number, tabelaIrrf: TabelaIrrf): { primeira: Centavos; segunda: Centavos; irrfSegunda: Centavos }` (1ª = 50% sem IRRF; 2ª = restante com IRRF integral menos retido); `type EntradaRescisao = { tipo: 'SEM_JUSTA_CAUSA' | 'JUSTA_CAUSA' | 'PEDIDO'; aviso: 'TRABALHADO' | 'INDENIZADO' | 'NINGUEM'; dataDesligamento: string; saldoSalariosDias: number; feriasVencidasDias: number; feriasProporcionaisDias: number }` — aviso indenizado projeta +1 avo de ferias/13º (a projeção está em `calcularRescisao`, não no tipo); `function calcularRescisao(e: EntradaRescisao & Pick<EntradaLinha, 'mestre' | 'tabelas' | 'dependentes'>): { verbas: VerbaCalculada[]; baseFgtsRescisorio: Centavos; multaFgts40: Centavos; irrf: Centavos }` (indenizações fora do IRRF; sem justa causa com aviso indenizado projeta +1 avo de 13º e férias).

- [ ] **Step 1:** Golden tests: 13º com 9 avos + projeção do aviso → 10 avos; parcelas com redutor IRRF na 2ª; rescisão sem justa causa (saldo + 13º prop + férias vencidas e proporcionais + multa 40% sobre FGTS acumulado informado); justa causa (sem multa, sem aviso); pedido (aviso trabalhado não indenizado; projeta avos quando cumprido? — regra: aviso trabalhado **integra** projeção só para férias/13º se indenizado depois; testar as duas).
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS → **Step 5:** commit `feat(folha): regras de decimo terceiro e rescisao`.

### Task 10: Orquestração do cálculo (`POST .../calcular`) + linhas

**Files:**
- Modify: `backend/prisma/schema.prisma` (`FolhaLinha`, `FolhaVerba`, `AdiantamentoFolha`) + migration `20261211060000_folha_linha`
- Create: `backend/src/folha/calculo.service.ts`, `backend/src/folha/linhas.controller.ts`, `backend/src/folha/adiantamentos.service.ts`
- Modify: auditoria RECURSOS += `FolhaLinha`; `docs/CONTRATO-FOLHA.md`
- Test: `backend/src/folha/calculo.service.spec.ts`, `backend/test/folha-calculo.e2e-spec.ts`

**Interfaces:**
- Consumes: tudo de regras + `TabelasFolhaService.resolver` + `MestresService.salarioNaCompetencia` + `ConvencoesService.resolver`.
- Produces: `CalcularService.calcular(tx, ator, competenciaId): Promise<{ linhas: number; recalculei: boolean }>` — exige estado CONSOLIDADA ou CALCULADA e bloqueia se algum snapshot ainda tiver pendências; roda `comporLinha` por vínculo (sem Prisma dentro das regras); substitui linhas anteriores (auditoria `REGISTROU` com `recalculei: true`); estado → CALCULADA. `GET /folha/competencias/:id/linhas` (por vínculo, verbas com `Tratamento` exposto); `POST /folha/competencias/:id/adiantamentos` (vínculo + valor, cria `AdiantamentoFolha`, entra na próxima `comporLinha` via `adiantamentosCentavos`).
- Models: `FolhaLinha { id, competenciaId, vinculoId, UNIQUE(competenciaId, vinculoId), liquido, baseInss, baseIrrf, baseFgts, calculadaEm }`; `FolhaVerba { id, linhaId, codigo, evento, valor, base?, tratamento Json }`; `AdiantamentoFolha { id, competenciaId, vinculoId, valor, diaPlanejado @db.Date?, criadoPorId }`.

- [x] **Step 1:** Testes: calcular com 2 vínculos grava linha+verbas com as bases dos golden das tasks 6–8 (reutilizar os mesmos cenários — é o teste de integração das regras com o orquestrador); recalcular em CALCULADA substitui e audita; calcular em ABERTA → 409; **property tests do padrão do repo**: `liquido === proventos − deducoes` em 1.000 linhas sintéticas geradas; `inss ≤ inssDe(teto)`; mesma entrada ⇒ mesma saída (determinismo); verba negativa só onde `DEDUCAO`.
- [x] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS (unit + e2e 5437) → **Step 5:** contrato + commit `feat(folha): calculo orquestrado com linhas, verbas e adiantamentos`.

### Task 11: Fechar, reabrir e suplementar (FECHADA imutável)

**Files:**
- Modify: `backend/src/folha/competencias.service.ts`, `backend/src/folha/competencias.controller.ts`
- Test: `backend/src/folha/competencias.service.spec.ts` (extender), `backend/test/folha-fechamento.e2e-spec.ts`

**Interfaces:**
- Produces: `POST .../fechar` (exige CALCULADA; grava `fechadaEm`, estado FECHADA, auditoria `CONCLUIU`); `POST .../reabrir` com `motivo` obrigatório (≥10 chars) → estado CALCULADA, `motivoReabertura` guarda histórico em auditoria `REABRIU` pesada (payload com contagem de linhas alteradas); **qualquer** mutation em FECHADA → 409 `competencia fechada` (guarda única em `competencias.service` usada por calcular/corrigir/adiantamentos — Review Focus 5). Retificação: competência fechada **não** se edita; corrige-se na competência seguinte com verba `DEDUCAO`/`PROVENTO` de estorno (`ESTORNO_FOLHA` no catálogo) — documentado no contrato.

- [x] **Step 1:** Testes: fechar sem calcular 409; fechar ok; tentar consolidar/adicionar adiantamento em FECHADA → 409; reabrir sem motivo 400; reabrir ok + auditoria; fechar denovo ok.
- [x] **Step 2:** FAIL → **Step 3:** implementar a guarda nos três mutantes → **Step 4:** PASS → **Step 5:** contrato + commit `feat(folha): fechamento imutavel com reabertura auditada`.

### Task 12: Holerite JSON + PDF determinístico

**Files:**
- Create: `backend/src/folha/holerite.service.ts`, `backend/src/folha/pdf/holerite-pdf.ts` (+ `holerite-pdf.spec.ts`)
- Modify: `backend/src/folha/linhas.controller.ts`
- Test: `backend/src/folha/pdf/holerite-pdf.spec.ts`, e2e em `backend/test/folha-calculo.e2e-spec.ts`

**Interfaces:**
- Produces: `GET /folha/linhas/:id/holerite` → `HoleriteJson = { competencia, empresa: { nome, cnpj }, empregado: { nome, cpfMascarado, cargo, matricula? }, verbas: { codigo, descricao, evento, valor }[], resumo: { proventos, deducoes, liquido }, bases: { inss, irrf, fgts }, mensagem: string }`; `?formato=pdf` → `application/pdf`. Nome/CPF vêm via leitura do módulo Pessoas (nunca duplicar; `PessoasService` já expõe leitura). PDF: `function pdfHolerite(h: HoleriteJson): Buffer` — **PDF escrito à mão** (PDF 1.4, fonte Helvetica core, sem timestamp/ID aleatório ⇒ bytes determinísticos; helpers internos à escolha). Auditoria `LEU` ao abrir holerite de terceiro (não é o próprio usuário).

- [ ] **Step 1:** Testes: JSON com cenários golden (soma confere com `resumo`); PDF: mesmos bytes para o mesmo `HoleriteJson` em duas chamadas e em dois processos (snapshot de hash); `PDF-1.4` no cabeçalho; e2e: `?formato=pdf` responde `application/pdf` e `Cache-Control: no-store`.
- [ ] **Step 2:** FAIL → **Step 3:** implementar o writer de PDF (objetos xref com offsets calculados; é o único algoritmo novo — escrever com calma e testar byte a byte em 3 entradas) → **Step 4:** PASS → **Step 5:** contrato + commit `feat(folha): holerite JSON e PDF deterministico`.

### Task 13: APIs de 13º, rescisão simulada e custos

**Files:**
- Create: `backend/src/folha/decimo.controller.ts` + service fino, `backend/src/folha/rescisoes.service.ts` + `rescisoes.controller.ts`, `backend/src/folha/custos.service.ts` (rota no controller de competências ou próprio)
- Modify: schema (`EventoDecimoTerceiro`, `RescisaoCalculo`) + migration `20261211070000_decimo_rescisao`; auditoria RECURSOS; `docs/CONTRATO-FOLHA.md`
- Test: specs unit + `backend/test/folha-rescisao.e2e-spec.ts`

**Interfaces:**
- Produces: `GET /folha/decimo-terceiro/progressao?empresaClienteId&ano` (avos por vínculo derivados das linhas das competências FECHADAS + médias de variáveis das linhas); `POST /folha/decimo-terceiro/parcelas` (`{ vinculoId, ano, parcela }` → calcula com `parcelasDecimo`, grava `EventoDecimoTerceiro`, não toca competência); `POST /folha/rescisoes/simular` (sem gravar, `calcularRescisao`); `POST /folha/rescisoes` (grava `RescisaoCalculo { tipo, aviso, dataDesligamento, resultado Json }` e **não** desliga ninguém — o vínculo continua desligando em Pessoas como hoje); `GET /folha/empresas/:id/custos?ano` (soma verbas FECHADAS por tratamento + empresariais apurados: FGTS 8% da base, CPP 20% + RAT(grau risco × FAP, campos novos em EmpresaCliente com default 3%/1.0) quando não Simples; Simples → CPP zero).
- `EmpresaCliente` ganha `regimeTributario String? ('SIMPLES'|'OUTRO')`, `grauRisco Int?`, `fap Decimal?` — migration aqui (é o "perfil contábil" mínimo que a folha precisa; o resto do conector 17 vem depois).

- [x] **Step 1:** Testes: progressão com 3 meses fechados → 3 avos + média HE; parcela 1 sem IRRF, parcela 2 com; simular não grava; gravar rescisão não muda `Vinculo.dataDesligamento` (garantir com teste explícito — fronteira com Pessoas); custos: empresa Simples tem CPP zero e FGTS 8% bate com `baseFgts`.
- [x] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS → **Step 5:** contrato + commit `feat(folha): decimo terceiro, simulacao de rescisao e custo por empresa`.

### Task 14: Exportação canônica (JSON + CSV)

**Files:**
- Create: `backend/src/folha/exportacao-folha.service.ts`, `backend/src/folha/exportacao-folha.controller.ts`
- Modify: `backend/src/exportacao/limite-exportacao.ts` (recurso novo), `docs/CONTRATO-FOLHA.md`
- Test: `backend/src/folha/exportacao-folha.service.spec.ts`, `backend/test/folha-exportacao.e2e-spec.ts`

**Interfaces:**
- Consumes: padrão `csv-admissao.ts` + `ExportacaoService`/limite por usuário (mesmo regime: limite, auditoria `EXPOROU`, nota de guarda do arquivo no contrato).
- Produces: `POST /folha/exportacao { empresaClienteId, competencia }` (só FECHADA → 422 se não) responde `{ json: string; csv: string }` (download) — JSON canônico: empresa, competência, linhas com verbas + tratamentos + bases + empresariais; CSV: cabeçalho fixo uma linha por verba (`empresa,competencia,vinculo,codigo,evento,valor,base`). **Não** existe ainda adaptador de ERP (decisão aberta nº 1 do dono — o formato canônico é o contrato estável).

- [ ] **Step 1:** Testes: só competência FECHADA exporta; CSV escapa aspas/vírgulas (padrão do CSV da admissão); limite por usuário responde igual ao da admissão; auditoria `EXPOROU`; valores batem com `GET linhas` (mesmo golden).
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS → **Step 5:** commit `feat(folha): exportacao canonica JSON e CSV com limite e auditoria`.

### Task 15: E2E completo, guarda "sem dinheiro" e fechamento da fase

**Files:**
- Create: `backend/test/folha.e2e-spec.ts`, `backend/test/folha-rls.e2e-spec.ts`, `backend/src/folha/sem-dinheiro.spec.ts`
- Modify: `docs/HANDOFF.md`, `docs/CONTRATO-FOLHA.md` (estado da fase A)

- [ ] **Step 1:** e2e completo (banco descartável na 5437, receita do HANDOFF): criar escritório com PESSOAS+PONTO+FOLHA → empresa + pessoa + vínculo + mestre com salário → marcar batidas com HE no Ponto → abrir/consolidar/corrigir/calcular/fechar → holerite JSON e PDF → exportar → conferir soma do CSV com o JSON; recalculo com auditoria; isolamento: escritório B não lê nada do A (404/lista vazia em todas as rotas `/folha/*`); flag desligada no meio do caminho → 403.
- [ ] **Step 2:** `folha-rls.e2e-spec.ts` no padrão das outras RLSS do repo (papel app não vê sem contexto; grants por coluna: `FolhaLinha` sem UPDATE direto — só via service transacional).
- [ ] **Step 3:** `sem-dinheiro.spec.ts`: lê todos os `.ts` de `src/folha/` com `fs` e falha se contiver `PIX`, `pix `, `codigo de barras`, `digicode`, `QR Code` (case-insensitive, exceto o próprio teste); rodar os gates completos do repo + `npx jest --runInBand src/folha` arquivo por arquivo.
- [ ] **Step 4:** Atualizar HANDOFF (fase A da folha implementada; ponteiros dos contratos; o que ficou para a fase B) e commitar `test(folha): e2e do fluxo completo, RLS e guarda sem-dinheiro`.

## Self-Review (executar antes de entregar ao dono)

1. **Cobertura da spec:** flag/mestre/competência/consolidação/cálculo itens 1–5/holerite/rescisão/13º/exportação/tabelas 2026 têm task; eSocial está fora (fase C por decisão); decisões abertas do dono não aparecem como task (formato ERP adiado de propósito).
2. **Passos:** cada step escreve uma coisa só; body de código só onde é algoritmo (PDF, redutor).
3. **Consistência de tipos:** `SnapshotConsolidado` (t5) = entrada do motor (t6–8); `comporLinha` (t7) é o que a t10 orquestra; `Centavos` único.
4. **Review Focus:** 1→t2/t15, 2→t6, 3→t8, 4→t2, 5→t11. ✔
5. **Proporção:** plano ≈ 3× a spec — aceitável para um motor com 4 sub-motores; nenhuma tarefa transcreve implementação.

## Notas de execução (desvios aprovados ao implementar)

- **Task 2:** `irrfDe(entrada: { rendimentoTributavel, deducoesLegais }, t)` — o redutor conta sobre o **rendimento** (não sobre a base); comparação desconto legal × simplificado dentro do resolver. Bordas do INSS têm tremor real de ≤1 centavo (constantes oficiais já arredondadas) — propriedade testada como `>= anterior - 1`. ids legíveis na seed (`tabelalegal-inss-2026` etc.).
- **Task 3:** `DependenteFolha` usa duas flags (`paraIrrf`, `paraSalarioFamilia`) em vez do enum `tipo` único — os dois benefícios podem coexistir no mesmo dependente. `convencaoFolhaId` sai do mestre e nasce na task 4. Serviços seguem o padrão do repo (`obter(escritorioId, usuarioId, ...)` abre o `tenant.run` internamente; só a porta `salariosDaCompetencia` recebe `tx` do consumidor) — o plano escreveu `(tx, ator, ...)`. A porta devolve **todas as vigências que tocam a competência** (períodos decifrados com `@db.Date`), não um único `Centavos`: reajuste retroativo (teto) é decisão do consumidor. CPF de dependente **não é mascarado** no `obter` individual (única leitura, auditada LEU, papel ADMIN/ANALISTA): a máscara ficaria só do lado das telas, que não existem nesta fase. Cifras por linha com AAD canônico (`aadDe(tabela, coluna, id, escritorioId)`): valor do salário, penção e bancário (JSON) e nome/CPF de dependente.
- **Task 4:** `resolver(tx, escritorioId, mestreId, competencia)` recebe o **id do mestre** (o plano dizia `mestreId` tambem, mas o caminho e mestre → vinculo → empresa, sem cache de convenio no mestre alem da ponte opcional). A ponte `convencaoFolhaId` no mestre nasceu aqui (adiada da task 3); a validacao "mesma empresa do vinculo" e do service (422 `convencao invalida`). PUT de convencao **nao aceita empresa no corpo** (whitelist do ValidationPipe da 400 em campo a mais — o contrato registra: empresa nao muda). Smoke HTTP das rotas entrou no `folha-mestres.e2e-spec.ts` (mesma app bootada; task 15 ganha o fluxo completo).
- **Task 13 (decisão do dono, 2026-12-09, D0 do plano de Conectores):** o perfil contábil da empresa (`regimeTributario`, `grauRisco`, `fap`) é do item 17 dos Conectores (`docs/superpowers/plans/2026-12-09-conectores-onda0.md`) e o `AvisoPrevio` é do item 8a. A Task 13 **não cria** essas colunas nem a migration delas: só lê de `EmpresaCliente`. Ela mantém `EventoDecimoTerceiro` e `RescisaoCalculo`. Depende dos itens 17 e 8a já mergeados.
- **Task 14 (2026-12-10, concluída):** `POST /folha/exportacao` (ver `docs/CONTRATO-FOLHA.md` 10-I). Desvios: (a) o arquivo não tem verba `descricao` (não gravada; o código é a chave), nem FGTS/CPP/RAT por linha (custo é anual, 10-F), nem verbas `INFORMATIVO` (o enum tem só PROVENTO e DEDUCAO); (b) limite com balde próprio para o recurso FOLHA, mesmo máximo e janela da admissão; (c) coluna `base` do CSV = uma base por verba (regra em 10-I, a validar com contador); (d) escritor de CSV extraído para `exportacao/csv-escrita.ts` e reusado pela admissão, sem mudar a saída dela; (e) `empresa` no JSON leva nome e CNPJ da empresa (sem dado de pessoa). Mutantes e números em `docs/REVISAO-FOLHA-TASK14.md`.
- **Task 12 (concluída em 2026-12-10, branch `feat/folha-holerite-rota`):** rota `GET /folha/linhas/:id/holerite` (JSON e `?formato=pdf`), mapa puro e mascara de CPF, porta `PessoasService.dadosParaHolerite`, LEU por abertura. Contrato 10-H. Desvios: rótulo curto de verba (até 12 caracteres); sem verba informativa no catálogo; PDF por `StreamableFile`; sem seção 10-G no contrato (usado 10-D). Prévia em CALCULADA é decisão a confirmar pelo dono.
