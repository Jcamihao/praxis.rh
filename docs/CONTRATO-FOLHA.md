# Contrato de Folha de pagamento (backend)

Design aprovado pelo dono em 2026-12-07 (`docs/superpowers/specs/2026-12-07-folha-backend-design.md`), executado pelo plano da fase A (`docs/superpowers/plans/2026-12-07-folha-fase-a.md`). **Só backend**: telas são projeto próprio do dono depois. Praxis.rh é um sistema de DP para empresas: **a folha nunca movimenta dinheiro** (sem PIX, boleto, banco nem ordem de pagamento; única exceção: a chave informativa `dadosBancarios.chavePix`, da v0.6.3) — o app calcula, fecha e exporta; quem paga é a empresa/contador, fora do app.

## 1. Módulo

Chave `FOLHA` em `MODULOS`, com CHECK ampliado por migration; exige `PESSOAS` ligado (409 ao ligar sem ele e ao desligar `PESSOAS` com `FOLHA` ligado), no desenho de `FERIAS`/`PONTO`. Toda rota com `@RequerModulo('FOLHA')` e `Cache-Control: no-store` (dado salarial). `criar-escritorio` não liga `FOLHA`.

## 2. Valores: centavos inteiros, sempre

Toda verba na API e no domínio é **inteiro em centavos** (`valorCentavos`). Nada de float, nada de `Decimal` na superfície. Arredondamento acontece **uma vez por verba**, meio para cima, em `src/folha/regras/valores.ts`. Os proventos usam frações inteiras para preservar meios centavos e rejeitam valores fora da faixa segura de inteiros. Datas de vigência são dia civil ISO (`YYYY-MM-DD`) no domínio e `@db.Date` no banco.

## 3. Tabelas legais (nacionais, leitura para todos)

`TabelaLegal`/`FaixaTabela` com `escritorioId` **nulo** (nacionais): leitura liberada a qualquer escritório pela policy; escrita **só** de migração (`GRANT` apenas a `praxis_rh_app` é SELECT; UPDATE/INSERT/DELETE só do dono). Vigências com `de`/`ate` fechados (seed 2026 termina `2026-12-31` — ano novo exige migration nova, fail-closed: `sem tabela para a competencia` bloqueia o lote). Resolução em `src/folha/regras/tabelas.ts` (puras): `inssDe`, `irrfDe({ rendimentoTributavel, deducoesLegais }, t)` (redutor da Lei 15.270/2025 conta sobre o **rendimento**; comparação desconto legal × simplificado dentro do resolver), `salarioFamiliaDe`. Fontes citadas no header da migration de seed.

## 4. Mestre de folha (por vínculo)

- **`MestreFolha`**: um por vínculo (`@@unique([vinculoId, escritorioId])`). Campo obrigatório: `cbo` (6 dígitos). Parâmetros de cálculo com defaults CLT: `minutosMensais` (13200), `adicionalHe50Bps` (5000), `adicionalHe100Bps` (10000), `adicionalNoturnoBps` (2000), `horaNoturnaMinutos` (53), `noturnoDas` (`22:00`), `noturnoAte` (`05:00`), opcionais `limiteHeMensalMinutos`, `insalubridadeBps`, `periculosidadeBps`, `sindicato`. Sensíveis **cifrados** (JSON, AAD `MestreFolha|<coluna>|<id>|<escritorioId>`): `pencao` (`{ tipo: 'PERCENTUAL', percentualBps }` xor `{ tipo: 'FIXO', valorCentavos }`, percentual 1..10000 bps) e `dadosBancarios` (informativo de destino do pagamento — quem paga é a empresa, fora do app). Dentro dele, `chavePix` é opcional: `{ tipo: CPF|CNPJ|EMAIL|TELEFONE|ALEATORIA, valor }`, validado por tipo (CPF e CNPJ com dígitos verificadores; telefone `+55` com 10 a 11 dígitos; aleatória em UUID). O valor nunca entra em log, auditoria ou mensagem de erro (400 não repete o valor). Fica cifrado junto com `dadosBancarios`; sem migration. `vtValorCentavos` e `beneficioValorCentavos` (inteiro em centavos como texto, cifrado com AAD `MestreFolha|<coluna>|<id>|<escritorioId>`, nulo = sem valor). `criadoPorId` nunca muda.
- **`SalarioVigencia`**: histórico por vigência, **nunca sobrescreve** (`@@unique([mestreId, desde])`). `valorCifrado` (centavos como string, AAD `SalarioVigencia|valorCifrado|<id>|<escritorioId>`). PUT com `salario.desde` fecha a vigência aberta no dia anterior; PUT repetido com o mesmo `desde` **corrige o valor e reabre** (idempotência); retroagir antes da vigência aberta = 422; `desde` antes da `dataAdmissao` = 422.
- **`DependenteFolha`**: `nomeCifrado`/`cpfCifrado` (AAD por linha), flags `paraIrrf` (padrão true) e `paraSalarioFamilia` (padrão false), vigência `desde`/`ate`. A lista do PUT **substitui o conjunto ativo**: quem sai ganha `ate = hoje` (dia civil, relógio injetável), nunca DELETE.

**DELETE não existe** em nenhuma das três: tudo se encerra com `ate` (histórico auditável). Grants: UPDATE só por coluna editável; chaves, `criadoPorId` e `desde` de salário são imutáveis para `praxis_rh_app`.

## 5. Convenções coletivas (parâmetros nomeados por empresa)

`ConvencaoFolha` por empresa cliente: `nome`, vigência `de`/`ate` (dia civil; `ate` nulo = aberta), `parametros` **JSONB validado fechado** — só as chaves `adicionalHe50Bps`/`adicionalHe100Bps`/`adicionalNoturnoBps` (0..20000), `pisoSalarialCentavos` (1..100M), `limiteHeMensalMinutos` (1..20000), `diasAvisoPrevio` (1..90); **chave desconhecida = 422**. Sobreposição de período na mesma empresa = 422 (o resolver precisa de resposta única). `arquivoId` opcional (upload do texto, FK composta). Sem DELETE por rota: vigência se encerra com `ate`.

O motor confronta com a lei via `confrontar(legal, convencao)` — **o mais benéfico ao empregado vence** (maior %, maior limite); `pisoSalarialCentavos` não altera cadastro: vira aviso na linha do motor (task 6+). O mestre escolhe a convenção do cálculo (`convencaoFolhaId`, conferido no service: existe e é da empresa do vínculo, senão 422); sem escolha, o `ConvencoesService.resolver(tx, escritorioId, mestreId, competencia)` pega a única da empresa que toca a competência (0 → `null`; >1 → 422 fail-closed; explícita fora da competência → 422).

## 6. Rotas (ADMIN e ANALISTA; `no-store`)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `GET /folha/mestres/:vinculoId` | — | 200 mestre completo decifrado (`salarios[]`, `dependentes[]` ativos, penção e bancário, `convencaoFolhaId`) ou 404 `mestre nao encontrado` / 404 vínculo inexistente; audita LEU |
| `PUT /folha/mestres/:vinculoId` | `GravarMestreDto`: `cbo` obrigatório; opcionais `sindicato`, parâmetros, `salario { valorCentavos≥1, desde }`, `pencao`/`dadosBancarios` (ausente = não toca, `null` = limpa), `dependentes[]` (com `id` = atualiza; sem = novo; ausentes da lista saem do conjunto), `convencaoFolhaId` (`null` limpa), `vtValorCentavos` e `beneficioValorCentavos` (inteiro ≥ 0; ausente = não toca, `null` = limpa; campo desconhecido, como `vtDescontoManual`, = 400) | 200 mestre completo; 422 `valor de deducao invalido` (defesa do service: o DTO já barra antes); 400 validação; 404 vínculo; 422 regras (`pencao invalida`, `salario desde anterior a admissao`, `salario nao pode retroagir antes da vigencia aberta`, `dependente nao encontrado`, `convencao invalida`); audita CRIOU/ALTEROU |
| `GET /folha/convencoes` | `empresaClienteId?` | 200 `{ id, nome, de, ate, parametros, empresaClienteId, arquivoId }[]`, mais recente primeiro |
| `GET /folha/convencoes/:id` | — | 200 detalhe ou 404 `convencao nao encontrada`; audita LEU |
| `POST /folha/convencoes` | `{ empresaClienteId, nome, de, ate?, parametros, arquivoId? }` | 201 convenção; 404 empresa; 422 (`parametros da convencao invalidos`, `periodo invalido`, `convencoes com periodo sobreposto`); audita CRIOU |
| `PUT /folha/convencoes/:id` | `{ nome, de, ate?, parametros, arquivoId? }` (empresa não muda) | 200; mesmos erros do POST (sobreposição ignora a própria linha); audita ALTEROU |

Papéis: `@Papeis('ADMIN', 'ANALISTA')` no controller de mestre (e de competência). Sem `@Papeis`, o `PapeisGuard` global deixa passar qualquer usuário autenticado. Hoje o enum `Papel` só tem ADMIN e ANALISTA, então o decorator não muda o acesso atual; um 403 de teste não é possível com o enum atual. Coberto por teste de metadata (`mestres.controller.spec.ts`).

Erros com mensagem fixa (sem eco de dados). Isolamento entre escritórios é 404 (igual PONTO), sem módulo ligado é 403.

## 7. Porta do motor

`MestresService.salariosDaCompetencia(tx, escritorioId, vinculoId, { ano, mes })` roda **dentro da transação do consumidor**: devolve as vigências que tocaram a competência (datas civis + `valorCentavos` decifrados, ordem crescente); sem mestre = 404; sem vigência tocando = 422 (`vinculo sem salario na competencia` — lote bloqueia). O cálculo de reajuste retroativo (teto = salário anterior) é do consumidor, com os períodos em mãos.

## 8. Auditoria

Ação `LEU` em GET de mestre; `CRIOU`/`ALTEROU` no PUT. Recurso `MestreFolha` (lista fechada de `auditoria.service.ts`). O alvo é sempre `MestreFolha:<uuid>` — nada sensível na trilha.

## 9. Competência e consolidação do Ponto

| Rota | Corpo / query | Resposta |
|---|---|---|
| `GET /folha/competencias` | `empresaClienteId` UUID, `ano` de 4 dígitos | 200 `{ itens }` em ordem de mês; audita LEU |
| `POST /folha/competencias` | `{ empresaClienteId, ano, mes }`, mês de 1 a 12 | 201 competência ABERTA; duplicata 409 `competencia ja existe`; audita CRIOU |
| `POST /folha/competencias/:id/consolidar` | — | 201 `{ competenciaId, estado, consolidadaEm, consolidacoes, avisos }`; audita REGISTROU |
| `PATCH /folha/consolidacoes/:id` | Campos editáveis de `dados`. `ferias` (`abonoDias`, `ausenciasPeriodoAquisitivo`, `periodos`) e `afastamentos` mudam por inteiro. Dias e minutos respeitam a extensão do mês. Cada afastamento deve tocar o mês. | 200 `{ id, vinculoId, dados, corrigidoEm }`; entrada inválida 400; audita ALTEROU |
| `POST /folha/competencias/:id/fechar` | — | 201 `{ id, estado, fechadaEm }`, só em CALCULADA; 409 `adiantamentos alterados. recalcule a competencia` quando a linha diverge do total lançado por vínculo; 422 `competencia com linha de liquido negativo` se qualquer linha da competência tem líquido < 0; audita CONCLUIU |
| `POST /folha/competencias/:id/reabrir` | `{ motivo }` obrigatório, 10 a 500 caracteres depois de cortar espaços das pontas | 201 `{ id, estado, motivoReabertura, linhasReabertas }`, só em FECHADA; grava `motivoReabertura`, limpa `fechadaEm`; audita REABRIU (e REGISTROU `FolhaLinha` quando reabre com linhas) |

As rotas de competência aceitam ADMIN e ANALISTA. Consolidação aceita ABERTA ou CONSOLIDADA e grava CONSOLIDADA. Reconsolidar substitui todas as linhas, inclusive correções e identificadores anteriores. Correções são aceitas só em CONSOLIDADA. Estado incompatível dá 409 `transicao invalida`. Empresa, competência e linha de outro escritório dão 404. Os recibos de escrita vêm dos registros gravados na mesma transação da auditoria.

**FECHADA é imutável (task 11).** Consolidar, corrigir, calcular, adicionar adiantamento e fechar uma competência FECHADA dão todos 409 `competencia fechada` — a guarda é única, no lock `CompetenciasService.travarPara` que toda mutação já atravessa; nenhuma rota precisa de checagem própria. Só a reabertura entra na FECHADA: exige motivo (10 a 500 caracteres, aparado), devolve a competência para CALCULADA com `motivoReabertura` gravado e `fechadaEm` limpo, e arqueta REABRIU. Fechar recusa competência com linha de líquido negativo (422) — a nota que a 10-A e a 10-E delegavam à task 11 é esta. O que escapou ao fechamento não se conserta na competência fechada: lança-se na competência seguinte uma verba `ESTORNO_FOLHA` (PROVENTO ou DEDUÇÃO) para o vínculo afetado, deixando a folha fechada intocada.

Uma falha de infraestrutura antes de confirmar a transação retorna 500 `gravacao nao realizada`. Se a aplicação concluiu a operação e o banco não confirmou o resultado, retorna 500 `resultado da gravacao desconhecido. confira na tela`. Nesse caso, confira o estado antes de enviar outra gravação.

Entram os vínculos com vigência em qualquer dia do mês, inclusive desligados durante o mês. A leitura agrupa jornadas, marcações, ajustes, ausências, feriados e parâmetros do mestre. O snapshot usa marcações completas no período ativo do vínculo, separa HE50 até o limite mensal aplicável e HE100 no excedente. A convenção integral ao período do vínculo usa o maior limite entre os valores definidos no mestre e na convenção. Sem valor em ambos, toda HE é HE50. Se a convenção parcial mudar a classificação dos minutos agregados, a consolidação e o cálculo automático retornam 422 `limite de horas extras sem rateio por vigencia da convencao`. O cálculo confere o limite também em snapshots automáticos anteriores à mudança. As classificações de snapshots corrigidos manualmente são preservadas. Os minutos noturnos usam a janela do mestre, descontando intervalos. O Ponto guarda batidas por dia civil, então uma janela que cruza a meia-noite é aplicada à faixa da madrugada e à faixa da noite de cada dia. Faltas vêm das ausências explícitas nos dias úteis. Marcações incompletas ou faltantes ficam para conferência no Ponto. O banco de horas do snapshot soma os deltas e ajustes da janela mensal.

Com Ponto desligado ou vínculo sem jornada cadastrada e sem marcação, a consolidação aceita campos de Ponto zerados e emite aviso. Os zeros são valores iniciais para conferência. Com Ponto ligado, ajustes do mês entram no banco de horas mesmo sem jornada e marcações. Ausências vigentes que ocupam o vínculo continuam disponíveis se FERIAS estiver ativo: férias, afastamento e falta entram no snapshot (ver 10-B).

`dados.pendencias` registra por vínculo o que exige confirmação. Campos pendentes ficam ausentes de `dados`: `ferias` quando há férias que começam no mês sem `abonoDias` ou sem base de faltas do período aquisitivo, e `afastamentos` quando há atestado ou licença sem espécie. O PATCH permite informar o campo completo e remove sua pendência após validação. O cálculo bloqueia enquanto qualquer linha tiver pendências (implementado na task 10; ver 10-E).

## 10. Motor de proventos

`calcularProventos` recebe o snapshot individual, as vigências salariais, os parâmetros do mestre, o salário mínimo da tabela resolvida e a convenção. A regra é pura e devolve verbas em centavos. `avisosProventos` sinaliza salário nominal abaixo do piso da convenção sem mudar valores.

O salário-base soma o valor mensal de cada vigência proporcionalmente aos dias úteis que ela cobre. A task 10 fornece `calendario` com `diasUteisDaCompetencia`, `admissao` e `desligamento` (dia civil ISO), além de `desde`, `ate` e `diasComVigor` em cada vigência salarial. As datas úteis saem da escala e dos feriados e devem coincidir em quantidade com `consolidado.diasUteisMes`, o denominador. O motor recorta essas datas pela vigência do vínculo e exige que cada dia aplicável pertença a exatamente uma vigência salarial. A contagem de cada vigência tem de coincidir com os dias comprovados. Calendário ausente, contraditório ou sem denominador confirmável bloqueia a folha.

As HE usam o valor por minuto da jornada mensal e o maior adicional entre mestre e convenção. A apuração isolada recebe minutos já classificados em HE50/HE100. O motor usa a taxa do mestre fora da vigência da convenção. Com vigência parcial, bloqueia somente se a taxa efetiva mudar para uma faixa que tenha minutos agregados, com 422 `minutos sem rateio por vigencia da convencao`. O adicional noturno usa a duração reduzida da hora noturna. Como os minutos noturnos chegam agregados, o motor exige um salário nominal único em todos os dias civis aplicáveis e bloqueia quando uma convenção altera o adicional em apenas parte desse período. O aviso de piso considera apenas os dias úteis em que coexistem vínculo, vigência salarial e convenção. A insalubridade usa o salário mínimo da tabela e a periculosidade usa o salário-base. Configurar as duas simultaneamente bloqueia a linha até definição da regra.

O motor bloqueia qualquer snapshot com pendências e rejeita HE ou noturno acima do total trabalhado. DSR sobre HE está implementado (10-B). Insalubridade e periculosidade simultâneas seguem bloqueadas por decisão anterior do dono. O catálogo bloqueia só `INDENIZADO` e `ESTORNO_FOLHA` (task 11). `FALTA` e `DSR_FALTA` sinalizam as bases remuneratórias que sofrem o desconto. A task 7 usa o evento da verba para aplicar o sinal. A classificação fiscal deve acompanhar a natureza de cada verba. [Tabelas do eSocial](https://www.gov.br/esocial/pt-br/documentacao-tecnica/leiautes-esocial-versao-s-1-3-nt-07-2026-rev-20-10-2026/tabelas.html)

## 10-A. Deduções (task 7)

Função pura `comporLinha(e)` em `src/folha/regras/deducoes.ts`, sem Prisma. Ordem fixa: faltas (FALTA e DSR_FALTA) → bases → INSS → pensão → IRRF → VT e benefício → adiantamento → salário-família (provento, fora das bases). A pensão veio antes do IRRF por decisão do dono (2026-12-09): ela reduz a base do IRRF.

- **Falta injustificada:** FALTA = salário mensal nominal × faltas ÷ dias úteis do mês. DSR_FALTA = fração exata ÷ 5 (calculado da fração, não da FALTA já arredondada). FALTA e DSR_FALTA são limitados ao salário-base proporcional do vínculo: se a soma passar dele, o DSR é cortado no que sobra e a linha sai com o aviso `falta excede salario`, sem base negativa. Mês com reajuste de salário bloqueia falta sem as datas: `falta em mes com reajuste exige as datas das faltas` (as datas ainda não existem no snapshot).
- **VT:** desconto = menor entre o custo do VT e 6% do salário-base proporcional, ambos proporcionais aos dias com benefício (dias aplicáveis ao vínculo − faltas injustificadas). Não existe desconto manual de VT (removido em 2026-12-09).
- **Benefício:** valor × dias com benefício ÷ dias úteis do mês.
- **Pensão:** campo `pencao` do mestre (nome real, cifrado com AAD). `FIXO` = valor; `PERCENTUAL` = bps sobre (base INSS − INSS). Entra como dedução legal do IRRF, junto com INSS e dependentes; pensão que zera a base do IRRF deixa IRRF 0.
- **Líquido negativo:** não lança erro. `comporLinha` devolve o valor real (negativo) e o aviso `liquido negativo`. **Quem impede fechar competência com linha assim é a task 11** (implementado: 422 `competencia com linha de liquido negativo` — ver seção 9).

> **Pensão no IRRF: regra a validar com contador; não usar em folha real antes disso.**

## 10-B. Férias, afastamento e DSR (task 8)

Decisões do dono de 2026-12-09. **Todas as regras abaixo são "a validar com contador"** (texto legal e tratamento fiscal): não são validade jurídica ainda.

**Fontes de dado (Ausencia, migration `20261213100000_ausencia_abono_especie`):**
- `abonoDias` INTEGER NULL, 0 a 10, só para `FERIAS` (CHECK). Nulo em férias que começam no mês = pendência `ferias`.
- `especie` TEXT NULL, só para `LICENCA` (CHECK): `AUXILIO_DOENCA`, `ACIDENTE_TRABALHO`, `MATERNIDADE`, `OUTRA`. Nulo em licença = pendência `afastamentos`.
- `GRANT UPDATE` por coluna ao `praxis_rh_app`. DTO aceita e devolve os dois campos; 400 com texto fixo (`abono so vale para ferias`, `especie so vale para licenca`, `abonoDias invalido`, `especie invalida`), sem ecoar o valor. Audita como `ALTEROU`.
- `ATESTADO` e licença sem espécie continuam pendência `afastamentos` (sem fonte definida).

**Snapshot (dados do vínculo):**
- `ferias`: `{ abonoDias, ausenciasPeriodoAquisitivo, periodos: [{inicio, fim}] }` ou `null`. `abonoDias` é a soma dos abonos das férias que **começam** no mês (abono entra na competência do início). `periodos` são as férias do mês, sem recorte, para o motor contar os dias.
- `afastamentos`: `[{especie, inicio, fim}]` sem recorte (a contagem dos 15 dias é corrida, pela data de início).
- `diasRepousoMes`: domingos e dias de `diasNaoUteis` do calendário do Ponto (feriados e pontes do escritório). Substitui `dsrMinutos` (removido).
- `faltasDescartadas`: falta em dia de férias ou afastamento (dia útil). Gera aviso.
- `ausenciasPeriodoAquisitivo`: FALTA do período aquisitivo das férias, contadas em **dias corridos** da Ausencia FALTA (a validar: CLT conta faltas, não dias corridos). Sem base (férias antes de 12 meses de vínculo) = pendência `ferias`.

**Precedência:** afastamento > férias > falta. Dia de férias ou afastamento não conta falta. Falta nesses dias vira `faltasDescartadas` com aviso `falta descartada por ferias ou afastamento`.

**Férias (CLT art. 130 e 143):**
- Direito por faltas: até 5 = 30 dias; 6 a 14 = 24; 15 a 23 = 18; 24 a 32 = 12; acima de 32 = perde o direito (sem verba; aviso `direito a ferias perdido...`).
- Dias de gozo pagos = dias das férias no mês, sem os dias de afastamento. Acima do direito, rejeita (`dias de ferias acima do direito`). O total de férias entre meses não é conferido aqui (a validar na marcação).
- `FERIAS` = salário ÷ 30 × dias (uma arredondagem). `TERCO_FERIAS` = salário × dias ÷ 90 (uma arredondagem, da fração exata).
- Abono: no máximo `min(10, floor(direito ÷ 3))`. Acima disso rejeita (`abono acima do limite de ferias`).
- `ABONO_FERIAS` = salário × abono × 4 ÷ 90: abono (÷ 30) mais 1/3 numa só verba, uma só arredondagem. Decisão de desenho: uma verba, não duas.
- Tratamento: `FERIAS` e `TERCO_FERIAS` tributam INSS, IRRF e FGTS. `ABONO_FERIAS` é indenizatório (nada tributa).
- Salário nominal das férias: vigência única no período; com reajuste no mês bloqueia (`minutos sem rateio por vigencia salarial`).

**Afastamento (cindimento):**
- `AUXILIO_DOENCA` e `ACIDENTE_TRABALHO`: dias 1 a 15 corridos do afastamento = empresa (`AFASTAMENTO_EMPRESA` = salário ÷ 30 × dias). Do 16º em diante = benefício do INSS: sem verba, sem base.
- `MATERNIDADE`: `SALARIO_MATERNIDADE` = salário ÷ 30 × dias no mês, provento que tributa INSS, IRRF e FGTS, marcado **compensável** (aviso `salario-maternidade compensavel no recolhimento`).
- `OUTRA`: dias sem remuneração, sem verba, aviso `afastamento sem remuneracao da empresa no mes`.
- `AFASTAMENTO_EMPRESA` tributa INSS, IRRF e FGTS, como salário.

**Salário-base:** a fração do mês exclui os dias úteis de férias e de afastamento (têm verba própria ou nenhuma). `PERICULOSIDADE` continua sobre o salário sem essa exclusão (decisão em aberto: a validar com contador).

**DSR sobre horas extras:** `DSR_HE` = (HE50 + HE100 do mês, já monetizadas) × diasRepousoMes ÷ diasUteisMes, uma arredondagem. Tributa INSS, IRRF e FGTS. Remove o bloqueio `regra de dsr sobre horas extras pendente`; o bloqueio de insalubridade + periculosidade simultâneas continua.

**Tratamentos novos (verbas.ts):** `ABONO_FERIAS` indenizatório; `AFASTAMENTO_EMPRESA` remuneratório; `SALARIO_MATERNIDADE` remuneratório e compensável. `INDENIZADO` e `ESTORNO_FOLHA` seguem bloqueados (task 11).

**Pendências em aberto (decisão do dono ou contador):** VT e benefício continuam descontados em dias de férias e afastamento (regra atual de dias com benefício); `PERICULOSIDADE` em dias de afastamento; contagem de faltas do aquisitivo em dias corridos; saldo de dias de gozo entre meses; pontes entram no DSR.

## 10-C. 13º e rescisão (task 9)

Decisões do dono de 2026-12-09, revisadas em 2026-12-09 (revisão sonnet). **Tudo a validar com contador** (texto legal e tratamento fiscal). Funções puras, sem Prisma: `regras/decimo.ts` (`accruedDecimo`, `parcelasDecimo`), `regras/tributacao-isolada.ts` (`descontosIsolados`), `regras/rescisao.ts` (`calcularRescisao`, `diasDoAvisoPrevio`), `regras/verbas.ts` (`exigirSaldoSemSalarioBase`). Tabelas entram já resolvidas (`tabelas.inss`, `tabelas.irrf`); nenhuma vigência nova.

**13º (`accruedDecimo({ salarioCentavos, meses, avosProjetados })`):**
- Salário vigente na data do cálculo (`salarioCentavos`) vale para **todos** os avos. Os meses carregam só dias de vínculo e variáveis. Não há salário por mês: aumento no ano não muda os avos anteriores (a validar).
- 1 avo por mês com 15 dias ou mais de vínculo no ano. 14 dias não contam (a validar).
- Média mensal de HE e adicionais: soma das variáveis dos meses que geram avo com dado ÷ quantidade desses meses. Mês de 14 dias com variável não entra na soma nem no divisor.
- Valor = (salário vigente + média) × avos ÷ 12. Uma arredondagem no total.
- Mês que gera avo sem dado de variáveis = pendência (`pendencias`); não entra no valor, não é presumido. A rescisão bloqueia.
- Projeção do aviso (`avosProjetados`) usa o mesmo salário vigente. Limite de 12 avos.
- Entrada validada: salário e dias dentro da faixa; no máximo 12 meses; mês não pode repetir; projeção de 0 a 12. Erro estável `dados do decimo invalidos`.

**Parcelas (`parcelasDecimo`):**
- 1ª parcela = 50% do acumulado, arredonda meio centavo para cima, sem descontos.
- 2ª parcela = total − 1ª, com INSS e IRRF sobre o 13º inteiro (`descontosIsolados`).
- INSS: `inssDe` com teto aplicado ao 13º (base própria, não soma ao salário do mês).
- IRRF: `irrfDe` com dependentes IRRF (`deducaoPorDependente`) e redutor. Base própria.
- Pensão não entra no IRRF do 13º (não modelada; a validar).

**Rescisão (`calcularRescisao`), entradas:** tipo, aviso, salário vigente no desligamento, dias do saldo (máximo 30; aviso trabalhado já entra aqui), anos completos de vínculo, férias vencidas (dias e flag de período concessivo vencido), avos de férias proporcionais do período em curso, saldo de FGTS informado (`saldoFgtsCentavos`), meses do ano.

Combinações aceitas (outras dão `combinacao de aviso e rescisao invalida`):

| Tipo | Aviso | 13º e férias proporcionais | Aviso indenizado | Multa FGTS (informativa) | Desconto de aviso |
|---|---|---|---|---|---|
| SEM_JUSTA_CAUSA | TRABALHADO | sim | não | sim | não |
| SEM_JUSTA_CAUSA | INDENIZADO | sim, com projeção | sim | sim | não |
| PEDIDO | TRABALHADO | sim | não | não | não |
| PEDIDO | NINGUEM | sim | não | não | sim (30 dias) |
| JUSTA_CAUSA | NINGUEM | não | não | não | não |
| ACORDO | qualquer | bloqueado | | | |

Fórmulas (uma arredondagem por verba):
- Aviso indenizado: 30 dias + 3 por ano completo, máximo 90 (Lei 12.506). Valor = salário ÷ 30 × dias. Exemplos: 5 anos = 45 dias; 10 anos = 60; 19 anos = 87; 20 anos ou mais = 90.
- Projeção do aviso indenizado: `floor(dias ÷ 30)` avos a mais no 13º e nas férias proporcionais (fração arredonda para baixo). O fim fictício do aviso não cria meses extras (desvio, ver abaixo).
- Férias vencidas: salário × dias × 4 ÷ 90 (terço embutido, indenizado).
- Férias proporcionais: salário × avos × 4 ÷ 36 (terço embutido, indenizado).
- Saldo de salário: salário × dias ÷ 30. INSS e IRRF próprios, separados do 13º.
- **Multa FGTS 40% (informativa):** `multaFgts40` = 40% × (saldo de FGTS informado + 8% × base FGTS da rescisão). Base FGTS = saldo de salário + 13º proporcional + aviso indenizado. Exemplo: 40% × (5.000,00 + 8% × 4.000,00) = 40% × 5.320,00 = 2.128,00. **A multa não entra em proventos, deduções nem líquido.** Vem com o aviso `multa depositada na conta do FGTS, nao paga na rescisao`. Fórmula a validar.
- Desconto de aviso (pedido sem cumprir): 30 dias de salário, DEDUCAO sem incidência (a validar).

**Tributação (a validar):**

| Verba | INSS | IRRF | FGTS |
|---|---|---|---|
| SALDO_SALARIO | sim (base própria) | sim (isolado) | sim |
| DECIMO_1A_PARCELA | não | não | sim |
| DECIMO_2A_PARCELA e DECIMO_PROPORCIONAL | sim (base própria, teto no 13º) | sim (isolado) | sim |
| AVISO_INDENIZADO | não | não | **sim** (Súmula 305 TST) |
| FERIAS_VENCIDAS, FERIAS_PROPORCIONAIS | não | não | não |
| AVISO_DESCONTADO | não | não | não |

**Divergência a validar com contador:** o plano e a primeira versão deste contrato diziam que aviso indenizado não tem incidência de FGTS. A decisão de 2026-12-09 (Súmula 305 TST) põe o aviso indenizado na base FGTS. INSS e IRRF continuam sem incidência.

**Verbas novas (`verbas.ts`):** DECIMO_1A_PARCELA, DECIMO_2A_PARCELA, DECIMO_PROPORCIONAL, DECIMO_INSS, DECIMO_IRRF, FERIAS_VENCIDAS, FERIAS_PROPORCIONAIS, AVISO_INDENIZADO, AVISO_DESCONTADO, SALDO_SALARIO. **MULTA_FGTS40 não é verba** (campo informativo). INSS e IRRF da rescisão reaproveitam os códigos existentes. `INDENIZADO` e `ESTORNO_FOLHA` seguem bloqueados.

**Guarda de composição (`exigirSaldoSemSalarioBase`, chamada em `comporLinha`):** linha com `SALDO_SALARIO` e `SALARIO_BASE` juntos lança `saldo de salario nao soma ao salario base do mes`.

**Bloqueios (erro estável, sem dado pessoal):**
- `rescisao por acordo depende de definicao do contador` (tipo ACORDO, fora desta task).
- `ferias vencidas fora do periodo concessivo dependem de definicao do contador` (sem cálculo em dobro).
- `adicional na rescisao depende de definicao do contador` (insalubridade ou periculosidade).
- `pensao na rescisao depende de definicao do contador`.
- `decimo com meses sem dado de variaveis`.
- `combinacao de aviso e rescisao invalida`, `dados da rescisao invalidos`, `decimo sem vinculo no ano`, `dados do decimo invalidos`, `dados de tributacao invalidos`.

**PENDÊNCIA OBRIGATÓRIA DA TASK 10 (fronteiras por data):** a Task 10 deve garantir que o saldo de salário cubra só os dias do mês do desligamento e que o SALARIO_BASE do mesmo mês não cubra esses dias. A guarda acima só pega composição por código na mesma linha, não por data. A Task 10 também fecha: avos do 13º por data de admissão e desligamento, e férias proporcionais por período aquisitivo real.

**Desvios do plano (registrados):**
1. Terço da rescisão embutido em FERIAS_VENCIDAS e FERIAS_PROPORCIONAIS (uma verba, uma arredondagem). TERCO_FERIAS tributa, e o tratamento é fixo por código.
2. Multa FGTS é campo informativo, não verba.
3. Pensão na rescisão é bloqueada, não modelada, e não entra no IRRF do 13º.
4. Aviso indenizado projeta `floor(dias ÷ 30)` avos, sem recalcular meses pelo fim fictício do aviso.
5. Rotas, migration e Prisma: nenhum nesta task (são da Task 13).

## 10-D. Holerite JSON e PDF (task 12, parte pura)

- Tipo `HoleriteJson` em `backend/src/folha/pdf/holerite-tipos.ts`. Valores em centavos inteiros.
- `validarHolerite` (`holerite-validacao.ts`) é a única porta de entrada. Lança `holerite invalido` (erro estável, sem eco de dado pessoal) para qualquer falha. Estrutura ou tipo errado (objeto ausente, lista que não é lista, `matricula: null`, número onde cabe texto) também vira `holerite invalido`, nunca `TypeError`.
- **Recusado (erro `holerite invalido`):**
  - competência fora de `AAAA-MM`;
  - texto obrigatório vazio ou só com espaços (empresa.nome, empresa.cnpj, empregado.nome, cargo, mensagem, verba.codigo, verba.descricao);
  - limites: `verba.codigo` 12 caracteres; `empresa.nome` e `empregado.nome` 120; `cargo` 80; `matricula` 20 (quando informada, não vazia); `empresa.cnpj` 18. Contagem em caracteres Unicode;
  - mais de 300 verbas;
  - `cpfMascarado` fora do formato `***.123.456-**` (3 asteriscos, 3 dígitos, 3 dígitos, hífen, 2 asteriscos). Qualquer outro formato é recusado, inclusive CPF completo, com 9, 10 ou 11 dígitos;
  - evento diferente de `PROVENTO` ou `DEDUCAO`, mesmo com valor zero;
  - valor de verba, base ou resumo que não seja inteiro seguro; verba negativa; base negativa;
  - `resumo` diferente da soma das verbas (`liquido = proventos - deducoes`, pode ser negativo); total de proventos ou deduções que estoure o inteiro seguro;
  - elemento de layout que não cabe nem em página vazia (na prática não ocorre com os limites acima).
- **Cortado (não é erro):** `descricao` e `mensagem` acima de 200 caracteres são cortados com reticências `...` (total 200). Empresa, CNPJ, nome, cargo e matrícula que não cabem em 515 pt na linha do cabeçalho são cortados com `...` para caber. Código e descrição de verba quebram em mais de uma linha dentro da coluna.
- `pdfHolerite(h): Buffer` gera PDF 1.4 escrito à mão, A4, Helvetica e Helvetica-Bold (AFM) com WinAnsi. Sem data, ID nem aleatoriedade: o mesmo holerite gera os mesmos bytes, testado entre processos com TZ e LANG diferentes e com hashes golden de 3 entradas.
- Caracteres: UTF-8 vira WinAnsi. Acentos do português e `€ … ‘ ’ “ ” – — •` saem como bytes próprios; o resto fora do repertório vira `?`; controles viram espaço. Parênteses e barra invertida são escapados; texto injetado não quebra a estrutura do arquivo.
- Layout: cabeçalho (empresa, CNPJ, competência por extenso, empregado), tabela de verbas com cabeçalho repetido em cada página, totais, líquido em destaque (com aviso se negativo), bases INSS, IRRF e FGTS, mensagem. Rodapé `página N de M`. Valores alinhados à direita usam a largura da Helvetica-Bold ou Helvetica conforme a fonte.
- Fica para a rota (depende da task 10): `GET /folha/linhas/:id/holerite` e `?formato=pdf`, leitura de nome e CPF pelo módulo Pessoas, auditoria `LEU`, e2e.

## 10-E. Orquestração do cálculo e adiantamentos (task 10)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `POST /folha/competencias/:id/calcular` | — | 201 `{ linhas, recalculei }`; audita REGISTROU `CompetenciaFolha:<id>` e REGISTROU `FolhaLinha` |
| `GET /folha/competencias/:id/linhas` | — | 200 `{ competenciaId, estado, linhas }`; cada linha traz `pessoa: { nome, cargo }` (nome decifrado pelo módulo Pessoas, cargo do vínculo; sem CPF nem e-mail); cada verba traz `origens` (mesma forma do holerite; `[]` quando não há); audita LEU `FolhaLinha` |
| `POST /folha/competencias/:id/adiantamentos` | `{ vinculoId, valorCentavos, diaPlanejado? }` | 201 recibo `{ id, competenciaId, vinculoId, valor, diaPlanejado }`; audita CRIOU `AdiantamentoFolha:<id>` |

**Calcular exige CONSOLIDADA ou CALCULADA** (409 `transicao invalida` nos demais estados) e trava a competência (`FOR NO KEY UPDATE`) durante a transação. Antes de compor, todo snapshot precisa estar sem `pendencias` (422 `snapshot de folha com pendencias`) — a tarefa 9 previa esse bloqueio. A partir daí a linha de cada vínculo é montada com leituras do próprio vínculo consolidado: dias úteis da jornada e feriados do mês (a mesma escala usada na consolidação — se divergirem do `diasUteisMes` do snapshot, o motor rejeita e a competência não muda), vigências salariais decifradas que tocam o mês, parâmetros e deduções cifradas do mestre, convenção resolvida pelo `ConvencoesService.resolver`, dependentes vigentes (IRRF e salário-família) e a soma dos adiantamentos da competência. A composição roda em `comporLinha` de `regras/deducoes.ts`. Dependente com vigência em todo o mês entra quando habilitado para IRRF ou salário-família. Dependente encerrado antes do mês ou com início após seu fim fica fora. Os limites são inclusivos em dia civil. Vigência parcial retorna 422 `dependente com vigencia parcial na competencia` até validação do critério com contador.

**Fail-closed:** qualquer erro de fonte ou de regra derruba o lote inteiro com 422 (mensagem em snake_case da regra, sem dado de usuário) e a competência mantém o estado anterior. Nada de escrita parcial.

**Recalcular substitui:** apaga `FolhaVerba` e `FolhaLinha` da competência e regrava (o papel `praxis_rh_app` não tem UPDATE nessas tabelas). `recalculei: true` sinaliza que o estado já era CALCULADA. A competência vira CALCULADA mesmo com zero linhas (empresa sem vínculo no mês).

**Linhas gravadas:** `FolhaLinha` guarda `liquido`, `baseInss`, `baseIrrf`, `baseFgts`, `avisos` (array) e `calculadaEm`; `liquido` pode ser negativo (aviso do contrato; quem impede o fechamento é a task 11). Cada `FolhaVerba` grava `tratamento` como snapshot do catálogo no momento do cálculo — leitura futura mostra o que valeu no cálculo, não o catálogo de hoje. `GET /linhas` devolve por vínculo em ordem de `vinculoId`, verbas em ordem `evento, codigo`.

**Adiantamentos:** só em CONSOLIDADA ou CALCULADA (a mesma trava do calcular; ABERTA e FECHADA dão 409). Exige snapshot do vínculo na competência (422 `vinculo sem consolidacao na competencia`). O lançamento entra na próxima composição via `adiantamentosCentavos`. Sob a mesma trava, o fechamento compara os valores lançados e calculados por vínculo. Divergência exige recálculo. `diaPlanejado` é dia civil válido opcional (422 `dia planejado invalido`). Sem rota de apagar: erro se compensa com outro lançamento.

**Desvios da task 10:** (a) o plano citava `MestresService.salarioNaCompetencia` — o service chama leituras diretas e decifradas por vínculo (mesmas AADs) para não consultar por campo solto; (b) `AdiantamentoFolha` entrou na lista fechada de recursos de auditoria (o plano só citava `FolhaLinha`) porque o POST cria registro próprio; (c) `FolhaVerba` não é recurso auditável separado — é parte da linha.

## 10-F. 13º, rescisão simulada e custo por empresa (task 13)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `GET /folha/decimo-terceiro/progressao` | `empresaClienteId` UUID, `ano` de 4 dígitos | 200 `{ empresaClienteId, ano, itens }` — um item por vínculo com linha de competência FECHADA no ano (`vinculoId`, `avos`, `valor`, `pendencias`, `erro`); 404 `empresa nao encontrada`; audita LEU |
| `GET /folha/decimo-terceiro/parcelas` | `empresaClienteId` UUID, `ano` de 4 dígitos | 200 `{ empresaClienteId, ano, itens }` — uma linha por parcela lançada no ano (`id`, `vinculoId`, `ano`, `parcela`, `avos`, `valorBruto`, `valorParcela`, `inss`, `irrf`, `liquido`, `criadoEm`), por vínculo e parcela; 404 `empresa nao encontrada`; audita LEU |
| `POST /folha/decimo-terceiro/parcelas` | `{ vinculoId, ano, parcela }` (1 ou 2) | 201 `{ id, vinculoId, ano, parcela, avos, valorBruto, valorParcela, inss, irrf, liquido }`; 404 vínculo/mestre; 409 `decimo ja lancado`; 422 mensagem estável da regra; audita CRIOU `EventoDecimoTerceiro:<id>` |
| `POST /folha/rescisoes/simular` | `RescisaoDto` (abaixo) | 201 `ResultadoRescisao` de 10-C, sem gravar nada |
| `POST /folha/rescisoes` | `RescisaoDto` | 201 `{ id, tipo, dataDesligamento, resultado }`; audita CRIOU `RescisaoCalculo:<id>` |
| `GET /folha/empresas/:empresaClienteId/custos` | `ano` de 4 dígitos | 200 `{ empresaClienteId, ano, competenciasFechadas, totais, encargos }`; 404 `empresa nao encontrada`; audita LEU |

**13º fora da folha do mês.** Os motores são os de 10-C (`accruedDecimo`/`parcelasDecimo`) e a fonte dos fatos é a própria folha: `avos` contam só meses com linha de competência FECHADA e ≥ 15 dias de vínculo no mês; a média de variáveis soma as verbas da linha cujo código está na lista pública `CODIGOS_VARIAVEIS_DECIMO` (HE50, HE100, ADICIONAL_NOTURNO, INSALUBRIDADE, PERICULOSIDADE, DSR_HE); o salário é o vigente na data do cálculo, via porta §7 filtrada pela data. Vínculo sem nenhum mês fechado fica fora da lista da progressão (varridos os com admissão até 31/12 e, se desligados, desligamento ≥ 1/1 do ano). Erro de leitura de salário de um vínculo vira `erro` no item (`avos` 0) e não derruba os demais.

**Parcela é evento próprio e imutável.** Única por (vínculo, ano, parcela) — repetir dá 409. Parcela 1 é o adiantado: sem INSS nem IRRF. Parcela 2 é o total atual do 13º menos o valor bruto da primeira parcela gravada para o mesmo vínculo e ano. Retorna 422 `primeira parcela do decimo nao lancada` se faltar a primeira ou `primeira parcela do decimo superior ao total apurado` se ela exceder o total atual. INSS e IRRF continuam apurados sobre o 13º inteiro e descontados da segunda parcela. A gravação trava o vínculo com `FOR NO KEY UPDATE`. `EventoDecimoTerceiro` é imutável na base: o papel `praxis_rh_app` só tem SELECT e INSERT — estorno se compensa com outro lançamento, como adiantamento em 10-E. A parcela não toca competência nenhuma.

**Rescisão.** `RescisaoDto` = `{ vinculoId, tipo, aviso, dataDesligamento, saldoSalariosDias, feriasVencidasDias, feriasVencidasForaDoConcessivo, avosFeriasProporcionais, saldoFgtsCentavos }` (aviso em `TRABALHADO | INDENIZADO | NINGUEM`; tipos de 10-C). O aviso entra no corpo e é guardado no JSON do snapshot — `AvisoPrevio` não tem tabela nesta fase (decisão do dono, 2026-12-09). Meses do ano do cálculo: linhas de competência **CALCULADA ou FECHADA** dão as variáveis; mês do desligamento sem linha entra sem dado e a regra bloqueia com 422 `decimo com meses sem dado de variaveis` — é preciso calcular a folha do mês antes de rescindir. `ACORDO` segue 422 (decisão aberta do contador, 10-C). `POST /folha/rescisoes` grava só o snapshot `{ aviso, entrada, resultado }`: **não** mexe em `Vinculo.dataDesligamento` (fronteira com Pessoas — desligar continua lá, garantido por teste e2e explícito), não cria folha nem linha, e `simular` não escreve nada.

**Custo por empresa.** A leitura varre as competências FECHADAS do ano e soma verbas por evento (`proventos`/`deducoes`) e as bases gravadas nas linhas (`baseInss`, `baseIrrf`, `baseFgts`). Encargos: FGTS 8% da `baseFgts`; CPP 20% e RAT (`grauRisco × FAP`) sobre a `baseInss` só quando a empresa não é `SIMPLES` — Simples tem CPP e RAT zero. Perfil contábil é o do item 17 dos Conectores (lê de `EmpresaCliente`, sem coluna nova — decisão do dono); defaults quando ausentes: grau 3, FAP 1,0. **Nada aqui é guia de recolhimento**: é custo apurado para decisão; a apuração previdenciária em si é do eSocial (fase C).

**Desvios da task 13:** (a) o plano previa migration do perfil contábil aqui — suprimida pela decisão do dono (lê do item 17, já na develop); (b) a rota `fechar` é da task 11 e ainda não estava na base do branch: o e2e monta competências FECHADA gravando direto o estado que o fechar grava, sem empilhar branch; (c) DTOs das rotas novas entram como **valor** (não `import type`) no controller: com `import type` o metatype vira `Object` e o ValidationPipe global é pulado em silêncio — pego pelo e2e; 400 é do pipe, 422 é da regra.

## 10-I. Exportação canônica da folha (task 14)

| Rota | Corpo | Resposta |
|---|---|---|
| `POST /folha/exportacao` | `{ empresaClienteId: UUID, competencia: 'AAAA-MM' }` (mês 01 a 12; campo a mais = 400) | 200 `{ json: string, csv: string }` com `Cache-Control: no-store`; 422 `competencia nao fechada` (qualquer estado que não seja FECHADA); 404 `empresa nao encontrada` (empresa de outro escritório) e `competencia nao encontrada`; 429 com `Retry-After` (limite); 403 sem módulo FOLHA; audita EXPOROU `CompetenciaFolha:<id>` |

Papéis: ADMIN e ANALISTA. Só competência **FECHADA** sai. A leitura e a auditoria rodam na mesma transação: se a auditoria falhar, a rota responde 5xx e nenhum arquivo vai no corpo (fail-closed).

**JSON canônico, versão 1** (string, 2 espaços, chaves em ordem fixa, valores em centavos inteiros, sem float):

```
{ versao: 1,
  empresa: { id, nome, cnpj },
  competencia: 'AAAA-MM',
  fechadaEm,                      // gravado na FECHADA (ISO 8601 UTC); nunca o relógio da exportação
  linhas: [ { vinculoId, pessoaId,
              verbas: [ { codigo, evento, tratamento: {tributavelInss, tributavelIrrf, baseFgts, indenizavel, compensavel}, valor, baseCalculo } ],
              bases: { inss, irrf, fgts },
              liquido,
              avisos: [ texto fixo de código ],
              calculadaEm } ],
  totais: { proventos, deducoes, liquido } }
```

- Linhas ordenadas por `vinculoId` (comparação de string em JS). Verbas pelo **rank do enum** `evento` (PROVENTO antes de DEDUCAO, a mesma ordem do `GET /linhas`, que ordena pelo enum do banco e não por string), depois `codigo`.
- `baseCalculo` = `FolhaVerba.base` gravada (inteiro, ou `null` quando não houver). `avisos` = lista gravada na linha (textos fixos das regras, sem dado pessoal). `calculadaEm` = gravado na linha, nunca o relógio da exportação. Versão do JSON continua 1.
- `totais.proventos` e `totais.deducoes` somam as verbas por evento; `totais.liquido` soma o `liquido` gravado de cada linha. Liquido negativo sai negativo.
- A exportação **não recalcula** nada: lê o que o cálculo (10-E) gravou.
- **Fonte x resumo:** o JSON é a **fonte completa**. O CSV é **resumo**: perde informação (ver regra da coluna `base` abaixo). Quem precisa de conferência fina usa o JSON.

**CSV:** BOM UTF-8, CRLF, escritor compartilhado com a admissão (`src/exportacao/csv-escrita.ts`: aspas RFC 4180, NUL removido, fórmula neutralizada com apostrofo). Cabeçalho fixo `empresa,competencia,vinculo,codigo,evento,valor,base`, **uma linha por verba**. `empresa` = id da empresa; `vinculo` = `vinculoId`; `valor` = centavos inteiros.

**Regra da coluna `base`** (a validar com o contador): a coluna recebe **uma categoria só** por prioridade: `inss` (tributável INSS), depois `irrf` (tributável IRRF), depois `fgts` (base FGTS). Sem nenhuma delas, fica vazia (INSS, IRRF, VT, ADIANTAMENTO etc.). Verba que compõe várias bases aparece só como a primeira: essa informação some do CSV e continua no JSON (`baseCalculo`, `bases`). Somar por `evento` no CSV fecha com os `totais` do JSON porque cada verba sai em uma linha só.
- **Decisão aberta do dono:** colunas separadas por base (`base_inss`, `base_irrf`, `base_fgts`) em vez de uma categoria. **Nesta versão o cabeçalho não muda.**

**O que o arquivo NÃO tem:** nome, CPF, e-mail, telefone, endereço, RG, dados bancários e nada de pessoa além dos ids (`vinculoId`, `pessoaId`). O ERP cruza pelos ids. Dados da **empresa** (id, nome, CNPJ) saem, porque são do cadastro da empresa. CNPJ mantido. **Decisão pendente do dono:** o nome da empresa sai ou não (risco: o nome de um MEI pode ser o nome de uma pessoa).

**Fora do arquivo nesta versão (não gravado, não inventado; pendência do dono ou de task futura):** `descricao` da verba (o banco guarda só o código); FGTS, CPP e RAT por linha (o custo é apurado por ano em 10-F, sem gravação por linha); verbas informativas (`TipoEventoVerba` tem só PROVENTO e DEDUCAO).

**Limite:** recurso `FOLHA` em `src/exportacao/limite-exportacao.ts`: 30 exportações por hora por usuário, mesma janela e mesma resposta 429 da admissão. O contador é separado do da admissão (decisão de implementação; o dono pode unir os dois baldes). **404, 422 e 5xx também consomem o limite** (a conta roda antes de qualquer leitura). O contador é em memória, por instância.

**Auditoria:** EXPOROU em `CompetenciaFolha` com o id da competência. Sem valor de campo, sem nome, sem CPF. Cada download grava um registro.

**NOTA DE GUARDA DO ARQUIVO:** o arquivo tem valores de pagamento (líquido, bases, verbas) por id, de uma competência fechada. Quem baixa é responsável por guardá-lo: acesso restrito, não anexar em e-mail ou chat sem controle, não deixar em pasta compartilhada aberta. O front avisa antes do primeiro download (como na exportação da admissão, `docs/CONTRATO-R2.md` seção 7).

**Fora desta entrega:** adaptador de ERP. É a decisão aberta nº 1 do dono; o formato canônico versão 1 é o contrato estável que ele vai consumir.

## 10-K. Descontos em folha por competência

Tabela `DescontoFolha` (migration `20261228100000_desconto_folha`). Tipos: UNIFORME, PLANO_SAUDE, OUTROS (descrição obrigatória só em OUTROS). Situação: PROPOSTO → APROVADO ou CANCELADO. **Só APROVADO entra no cálculo.**

| Rota | Papel | Resposta |
| --- | --- | --- |
| `POST /folha/descontos` | ADMIN, ANALISTA | 201 recibo `{ id, competenciaId, vinculoId, tipo, valorCentavos, situacao }`; audita PROPOS_DESCONTO_FOLHA |
| `GET /folha/descontos?competenciaId=&vinculoId=` | ADMIN, ANALISTA | lista com descrição e referência decifradas; 404 se a competência não é do escritório |
| `POST /folha/descontos/:id/aprovar` | ADMIN | 201 `{ id, situacao, aprovadoEm }`; 409 `desconto nao esta proposto`; audita APROVOU_DESCONTO_FOLHA |
| `POST /folha/descontos/:id/cancelar` | ADMIN | 201 `{ id, situacao }`; 409 `desconto ja cancelado`; audita CANCELOU_DESCONTO_FOLHA |

Regras: `autorizacaoEm` (data da autorização escrita do colaborador) não pode ser futura; `autorizacaoRef` diz onde está o documento assinado (texto curto, sem arquivo). Toda mutação passa pelo lock da competência: em FECHADA dá 409 `competencia fechada`. Descrição e referência são cifradas (AAD da tabela); valor fica em claro, como em `AdiantamentoFolha`. Os três descontos são SEM_INCIDENCIA: não mudam base de INSS, IRRF nem FGTS.

**Teto (HIPÓTESE a validar com o advogado, CLT art. 462):** `LIMITE_DESCONTOS_BPS = 3000` sobre o bruto da linha = total de proventos **sem o salário-família** (benefício previdenciário, não salário: incluí-lo inflaria o teto; a base sem ele é a mais restritiva). Além do teto, o desconto nunca passa do líquido que sobra antes dele (proventos menos as demais deduções): o desconto sozinho não deixa o líquido negativo. Os aprovados entram na ordem UNIFORME, PLANO_SAUDE, OUTROS até esse limite. O excedente não entra no líquido e sai como aviso `descontos acima do limite do bruto: excedente nao aplicado`.

**Fechamento:** compara os descontos gravados na linha com os aprovados de hoje; divergência dá 409 `descontos alterados. recalcule a competencia`.

**Holerite e exportação:** o holerite mostra as linhas `DESC_UNIF`, `DESC_PLAN`, `DESC_OUTR`. A exportação canônica (JSON v1 e CSV) lista as verbas por código: passam a existir os códigos `DESCONTO_UNIFORME`, `DESCONTO_PLANO_SAUDE` e `DESCONTO_OUTROS`, evento `DEDUCAO`, sem categoria na coluna `base` (SEM_INCIDENCIA). O consumidor do contrato precisa aceitar esses códigos novos; o formato (colunas, versão) não muda.

**"Hoje" da autorização:** dia civil de America/Sao_Paulo (não UTC).

**Desvios:** (a) a tela é a da competência, com seção "Descontos" (não há tela por pessoa); (b) o ensaio de migração ganhou o passo opcional `semente-pos.sql` (depois do migrate do HEAD, FKs ligadas) para tabelas criadas pelo HEAD; `DescontoFolha` é a primeira.

## 10-G. Guardas da fase A (task 15)

Três arquivos de teste permanente — quem mexer na folha não os quebra:

- `backend/test/folha.e2e-spec.ts` — o portão. Com o módulo FOLHA desligado, as 20 rotas centrais respondem 403; outro escritório recebe 404 em todas elas; nenhuma resposta das rotas centrais tem chave de resposta que lembre pagamento (varredura recursiva); e `DINHEIRO` não existe no catalogo `MODULOS` (a rotacao de dinheiro nao pode ser ligada). O "nao-admin nao abre a rotacao" e provado pela ausencia de rota: abrir modulo so acontece pelo `ModulosService`, nunca por HTTP.
- `backend/test/folha-rls.e2e-spec.ts` — suíte serial (registrada em `test/jest-e2e.json` e `test/jest-e2e-serial.json`), papel `praxis_rh_app` nas 11 tabelas da folha: RLS `tenant_isolation` com FORCE; sem UPDATE nas imutiveis (`FolhaLinha`, `FolhaVerba`, `AdiantamentoFolha`, `EventoDecimoTerceiro`, `RescisaoCalculo` — grant e provado tambem em execucao, com `permission denied`); sem DELETE fora de consolidacao/linha/verba; UPDATE coluna por coluna exatamente nas listas da migration; CHECKs vivos (`AdiantamentoFolha_valor_check`, `CompetenciaFolha_ano_mes_check`, checks do decimo e da rescisao) e o enum fechado — nao existe estado `PAGA`.
- `backend/test/folha-sem-dinheiro.e2e-spec.ts` — a guarda que percorre os caminhos de codigo: rotas dos controllers lidas por metadata do Nest (nenhuma rota de pagamento, nenhuma rota `ligar`/`desligar`, nenhum `DELETE`), fontes de `src/folha` sem `PIX`/codigo de barras/digicode/QR code (única exceção: o identificador `chavePix`/`ChavePixDto`), `EstadoCompetencia` com os quatro valores conhecidos, e as tabelas da folha exatamente as 11 — **tabela nova na folha = auditar aqui e atualizar as listas**.

Desvio da task 15: o plano nomeou a guarda `test/folha-sem-dinheiro.spec.ts`; ela virou `test/folha-sem-dinheiro.e2e-spec.ts` porque o jest unitario so percorre `src/` e o e2e so roda `*.e2e-spec.ts` — um `.spec.ts` solto em `test/` nunca executaria. O fluxo dourado completo do step 1 (batidas no Ponto → holerite PDF → soma do CSV) espera as rotas do holerite (task 12) e da exportacao (task 14); a parte de consolidacao a partir das batidas ja e coberta pelo `folha-consolidacao.e2e-spec.ts`.

## 10-H. Holerite: rota, formatos, mapeamento e auditoria (task 12)

**Rota:** `GET /folha/linhas/:id/holerite` (papéis ADMIN e ANALISTA, módulo FOLHA). Resposta sem cache: `Cache-Control: no-store` e `Pragma: no-cache`.

| Formato | Resposta |
|---|---|
| sem `formato`, ou `formato=json` | 200 `HoleriteJson` (10-D) |
| `formato=pdf` | 200 `application/pdf`, `Content-Disposition: attachment; filename="holerite-AAAA-MM-<8 primeiros caracteres do id da linha>.pdf"`. O nome não tem dado pessoal. |
| outro valor (`xml`, `PDF`...), ou o parâmetro repetido (`?formato=pdf&formato=pdf`) | 400 `formato invalido`, sem eco do valor |

**Erros:**
- 404 `linha nao encontrada`: id inexistente ou de outro escritório (a busca sempre filtra pelo escritório do token).
- 409 `competencia sem calculo`: competência em ABERTA ou CONSOLIDADA.
- 422 `cpf ausente`: CPF da pessoa ausente ou sem 11 dígitos. Mensagem distinta, sem eco de dado.
- 422 `holerite invalido`: validação de 10-D recusou (resumo diferente da soma das verbas, mais de 300 verbas, texto fora do limite), verba com código fora do catálogo, CNPJ sem 14 dígitos, ou PDF que não cabe. Não ecoa dado pessoal.
- 400 do pipe (id que não é UUID): nenhuma leitura feita.
- Em todos os 422 e 400 acima não há LEU. A entrega (JSON ou PDF) é montada dentro da transação, antes da LEU.
- 5xx: falha ao gravar a LEU. Nada é devolvido (fail-closed).
- 404 também para pessoa da linha que não existe mais; erro de decifragem do CPF ou do nome vira 5xx sem LEU.

**Estados que geram holerite:** CALCULADA (prévia) e FECHADA. A prévia é **decisão a confirmar pelo dono**: se ele não aceitar, a rota responde 409 em CALCULADA.

**Mensagem fixa (`mensagem`):**
- FECHADA: `Holerite da competência fechada.`
- CALCULADA: `PRÉVIA: competência ainda não fechada; valores podem mudar.`

**Mapeamento** (regra pura em `src/folha/holerite-mapa.ts`):
- `competencia`: `AAAA-MM`.
- `empresa`: nome da empresa e CNPJ formatado `XX.XXX.XXX/XXXX-XX` (o banco guarda 14 dígitos).
- `empregado`: nome da Pessoa e `cpfMascarado` no formato `***.ddd.ddd-**` (dígitos 4 a 9 do CPF). Os dados vêm pela porta `PessoasService.dadosParaHolerite`, que decifra só nome e CPF.
- `empregado.cargo`: cargo do vínculo **na data final da competência** (`VinculosLeituraService.valoresNaData`). Não é o cargo atual. Sem matrícula.
- `verbas`: só linhas com evento `PROVENTO` ou `DEDUCAO`. Qualquer outro evento fica fora de verbas e do resumo. `codigo` é o rótulo curto do catálogo (até 12 caracteres, `holerite-rotulos.ts`) e `descricao` é fixa. Ordem: proventos antes das deduções; dentro de cada grupo, pelo código do catálogo. Valores em centavos inteiros.
- `resumo`: `proventos` = soma dos PROVENTO; `deducoes` = soma dos DEDUCAO; `liquido` = `FolhaLinha.liquido` **gravado**, não recalculado. Líquido negativo é válido (o PDF avisa).
- `bases`: `baseInss`, `baseIrrf`, `baseFgts` da linha.

**Auditoria:** cada abertura, em JSON ou em PDF, grava `LEU` com alvo `FolhaLinha:<linhaId>`, na mesma transação da leitura. Não grava valor de campo. Não há "próprio usuário" nesta fase (não existe login de colaborador), então toda abertura é auditada. Se a LEU falhar, a leitura cai e nada é devolvido.

**Limites:** até 300 verbas; textos e CPF conforme 10-D.

**Fora desta fase:** holerite para o colaborador (sem login de colaborador), assinatura, envio por e-mail, versões do holerite.

**Desvios da task 12:**
(a) `codigo` da verba é o rótulo curto (limite de 12 caracteres do validador); o código do banco pode ser maior.
(b) O catálogo de verbas não tem verba informativa. O mapa filtra pelo evento, e o teste cobre um evento fora de PROVENTO/DEDUCAO.
(c) `PessoasService` não tinha leitura mínima para o holerite. Foi criado `dadosParaHolerite`, que lê só nome e CPF.
(d) O PDF sai como `StreamableFile`. Um `Buffer` devolvido direto virava JSON no fio; o e2e pegou isso.
(e) O brief da task 12 citava uma seção 10-G; a 10-G é a guarda da task 15 (seção própria). O holerite usa 10-D.
(f) O e2e cria a linha em competência CONSOLIDADA direto no banco como dono, porque nenhuma rota gera linha nesse estado.


## 10-J. Correções da revisão geral: dados legados e limitações conhecidas (2026-12-11)

Revisão independente (sonnet): aprovado com ressalvas. A folha ainda não tem dados reais; antes de levar a qualquer ambiente com dados, conferir:

```sql
-- Adiantamento lançado em vínculo sem consolidação travaria o fechamento (409 adiantamentos alterados).
SELECT a."competenciaId", a."vinculoId" FROM "AdiantamentoFolha" a
LEFT JOIN "ConsolidacaoVinculo" c ON c."competenciaId" = a."competenciaId" AND c."vinculoId" = a."vinculoId"
WHERE c.id IS NULL;
```

Resultado esperado: zero linhas. Se houver, consolidar o vínculo ou tratar o lançamento antes do fechamento.

Limitações aceitas (a revisitar com o contador):
- 13º e rescisão leem dependentes com `ate: null` (`mestre-motor.ts`); dependente com `ate` futuro fica fora do IRRF do 13º. Só o cálculo mensal usa vigência.
- 2ª parcela do 13º: o líquido `valorParcela - inss - irrf` pode ficar negativo se a 1ª parcela for quase igual ao total; não há aviso.
- Bloqueio de dependente parcial compara com o mês inteiro, não com o período ativo do vínculo: vínculo admitido no meio do mês com dependente desde a admissão pode dar 422 indevido (falha para o lado seguro). Também bloqueia dependente com `paraIrrf` e `paraSalarioFamilia` falsos.
- Reclassificação de HE50/HE100 só vale para snapshot automático (`corrigidoEm === null`); snapshot corrigido à mão mantém a classificação antiga.
- Convenção explícita do mestre agora também filtra por `empresaClienteId`: convenção de outra empresa dá 422 `convencao do mestre nao encontrada`.

## 11. Próximas tarefas da fase A (este arquivo cresce com elas)

Fechamento (task 11) integrado: o bloqueio de linha com líquido negativo está na seção 9. Holerite (12): parte pura em 10-D; rota, formatos e auditoria em 10-H. Exportações (14) — cada uma documenta suas rotas aqui. O motor de 13º/rescisão (task 9) está em 10-C; a orquestração do cálculo e adiantamentos (task 10), em 10-E; as rotas de 13º/rescisão/custo (task 13), em 10-F; as guardas da fase (task 15), em 10-G.
