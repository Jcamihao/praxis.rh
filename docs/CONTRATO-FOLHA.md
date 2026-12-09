# Contrato de Folha de pagamento (backend)

Design aprovado pelo dono em 2026-12-07 (`docs/superpowers/specs/2026-12-07-folha-backend-design.md`), executado pelo plano da fase A (`docs/superpowers/plans/2026-12-07-folha-fase-a.md`). **Só backend**: telas são projeto próprio do dono depois. Praxis.rh é um sistema de DP para empresas: **a folha nunca movimenta dinheiro** (sem PIX, boleto, banco nem ordem de pagamento) — o app calcula, fecha e exporta; quem paga é a empresa/contador, fora do app.

## 1. Módulo

Chave `FOLHA` em `MODULOS`, com CHECK ampliado por migration; exige `PESSOAS` ligado (409 ao ligar sem ele e ao desligar `PESSOAS` com `FOLHA` ligado), no desenho de `FERIAS`/`PONTO`. Toda rota com `@RequerModulo('FOLHA')` e `Cache-Control: no-store` (dado salarial). `criar-escritorio` não liga `FOLHA`.

## 2. Valores: centavos inteiros, sempre

Toda verba na API e no domínio é **inteiro em centavos** (`valorCentavos`). Nada de float, nada de `Decimal` na superfície. Arredondamento acontece **uma vez por verba**, meio para cima, em `src/folha/regras/valores.ts`. Os proventos usam frações inteiras para preservar meios centavos e rejeitam valores fora da faixa segura de inteiros. Datas de vigência são dia civil ISO (`YYYY-MM-DD`) no domínio e `@db.Date` no banco.

## 3. Tabelas legais (nacionais, leitura para todos)

`TabelaLegal`/`FaixaTabela` com `escritorioId` **nulo** (nacionais): leitura liberada a qualquer escritório pela policy; escrita **só** de migração (`GRANT` apenas a `praxis_rh_app` é SELECT; UPDATE/INSERT/DELETE só do dono). Vigências com `de`/`ate` fechados (seed 2026 termina `2026-12-31` — ano novo exige migration nova, fail-closed: `sem tabela para a competencia` bloqueia o lote). Resolução em `src/folha/regras/tabelas.ts` (puras): `inssDe`, `irrfDe({ rendimentoTributavel, deducoesLegais }, t)` (redutor da Lei 15.270/2025 conta sobre o **rendimento**; comparação desconto legal × simplificado dentro do resolver), `salarioFamiliaDe`. Fontes citadas no header da migration de seed.

## 4. Mestre de folha (por vínculo)

- **`MestreFolha`**: um por vínculo (`@@unique([vinculoId, escritorioId])`). Campo obrigatório: `cbo` (6 dígitos). Parâmetros de cálculo com defaults CLT: `minutosMensais` (13200), `adicionalHe50Bps` (5000), `adicionalHe100Bps` (10000), `adicionalNoturnoBps` (2000), `horaNoturnaMinutos` (53), `noturnoDas` (`22:00`), `noturnoAte` (`05:00`), opcionais `limiteHeMensalMinutos`, `insalubridadeBps`, `periculosidadeBps`, `sindicato`. Sensíveis **cifrados** (JSON, AAD `MestreFolha|<coluna>|<id>|<escritorioId>`): `pencao` (`{ tipo: 'PERCENTUAL', percentualBps }` xor `{ tipo: 'FIXO', valorCentavos }`, percentual 1..10000 bps) e `dadosBancarios` (informativo de destino do pagamento — quem paga é a empresa, fora do app). `vtValorCentavos` e `beneficioValorCentavos` (inteiro em centavos como texto, cifrado com AAD `MestreFolha|<coluna>|<id>|<escritorioId>`, nulo = sem valor). `criadoPorId` nunca muda.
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

As rotas de competência aceitam ADMIN e ANALISTA. Consolidação aceita ABERTA ou CONSOLIDADA e grava CONSOLIDADA. Reconsolidar substitui todas as linhas, inclusive correções e identificadores anteriores. Correções são aceitas só em CONSOLIDADA. Estado incompatível dá 409 `transicao invalida`. Empresa, competência e linha de outro escritório dão 404. Os recibos de escrita vêm dos registros gravados na mesma transação da auditoria.

Uma falha de infraestrutura antes de confirmar a transação retorna 500 `gravacao nao realizada`. Se a aplicação concluiu a operação e o banco não confirmou o resultado, retorna 500 `resultado da gravacao desconhecido. confira na tela`. Nesse caso, confira o estado antes de enviar outra gravação.

Entram os vínculos com vigência em qualquer dia do mês, inclusive desligados durante o mês. A leitura agrupa jornadas, marcações, ajustes, ausências, feriados e parâmetros do mestre. O snapshot usa marcações completas no período ativo do vínculo, separa HE50 até o limite mensal do mestre e HE100 no excedente. Sem limite, toda HE é HE50. Os minutos noturnos usam a janela do mestre, descontando intervalos. O Ponto guarda batidas por dia civil, então uma janela que cruza a meia-noite é aplicada à faixa da madrugada e à faixa da noite de cada dia. Faltas vêm das ausências explícitas nos dias úteis. Marcações incompletas ou faltantes ficam para conferência no Ponto. O banco de horas do snapshot soma os deltas e ajustes da janela mensal.

Com Ponto desligado ou vínculo sem jornada cadastrada e sem marcação, a consolidação aceita campos de Ponto zerados e emite aviso. Os zeros são valores iniciais para conferência. Com Ponto ligado, ajustes do mês entram no banco de horas mesmo sem jornada e marcações. Ausências vigentes que ocupam o vínculo continuam disponíveis se FERIAS estiver ativo: férias, afastamento e falta entram no snapshot (ver 10-B).

`dados.pendencias` registra por vínculo o que exige confirmação. Campos pendentes ficam ausentes de `dados`: `ferias` quando há férias que começam no mês sem `abonoDias` ou sem base de faltas do período aquisitivo, e `afastamentos` quando há atestado ou licença sem espécie. O PATCH permite informar o campo completo e remove sua pendência após validação. O cálculo bloqueia enquanto qualquer linha tiver pendências (implementado na task 10; ver 10-C).

## 10. Motor de proventos

`calcularProventos` recebe o snapshot individual, as vigências salariais, os parâmetros do mestre, o salário mínimo da tabela resolvida e a convenção. A regra é pura e devolve verbas em centavos. `avisosProventos` sinaliza salário nominal abaixo do piso da convenção sem mudar valores.

O salário-base soma o valor mensal de cada vigência proporcionalmente aos dias úteis que ela cobre. A task 10 fornece `calendario` com `diasUteisDaCompetencia`, `admissao` e `desligamento` (dia civil ISO), além de `desde`, `ate` e `diasComVigor` em cada vigência salarial. As datas úteis saem da escala e dos feriados e devem coincidir em quantidade com `consolidado.diasUteisMes`, o denominador. O motor recorta essas datas pela vigência do vínculo e exige que cada dia aplicável pertença a exatamente uma vigência salarial. A contagem de cada vigência tem de coincidir com os dias comprovados. Calendário ausente, contraditório ou sem denominador confirmável bloqueia a folha.

As HE usam o valor por minuto da jornada mensal e o maior adicional entre mestre e convenção. A apuração isolada recebe minutos já classificados em HE50/HE100. O adicional noturno usa a duração reduzida da hora noturna. Como os minutos noturnos chegam agregados, o motor exige um salário nominal único em todos os dias civis aplicáveis e bloqueia quando uma convenção altera o adicional em apenas parte desse período. O aviso de piso considera apenas os dias úteis em que coexistem vínculo, vigência salarial e convenção. A insalubridade usa o salário mínimo da tabela e a periculosidade usa o salário-base. Configurar as duas simultaneamente bloqueia a linha até definição da regra.

O motor bloqueia qualquer snapshot com pendências e rejeita HE ou noturno acima do total trabalhado. DSR sobre HE está implementado (10-B). Insalubridade e periculosidade simultâneas seguem bloqueadas por decisão anterior do dono. O catálogo bloqueia só `INDENIZADO` e `ESTORNO_FOLHA` (tasks 9 e 11). `FALTA` e `DSR_FALTA` sinalizam as bases remuneratórias que sofrem o desconto. A task 7 usa o evento da verba para aplicar o sinal. A classificação fiscal deve acompanhar a natureza de cada verba. [Tabelas do eSocial](https://www.gov.br/esocial/pt-br/documentacao-tecnica/leiautes-esocial-versao-s-1-3-nt-07-2026-rev-20-10-2026/tabelas.html)

## 10-A. Deduções (task 7)

Função pura `comporLinha(e)` em `src/folha/regras/deducoes.ts`, sem Prisma. Ordem fixa: faltas (FALTA e DSR_FALTA) → bases → INSS → pensão → IRRF → VT e benefício → adiantamento → salário-família (provento, fora das bases). A pensão veio antes do IRRF por decisão do dono (2026-12-09): ela reduz a base do IRRF.

- **Falta injustificada:** FALTA = salário mensal nominal × faltas ÷ dias úteis do mês. DSR_FALTA = fração exata ÷ 5 (calculado da fração, não da FALTA já arredondada). FALTA e DSR_FALTA são limitados ao salário-base proporcional do vínculo: se a soma passar dele, o DSR é cortado no que sobra e a linha sai com o aviso `falta excede salario`, sem base negativa. Mês com reajuste de salário bloqueia falta sem as datas: `falta em mes com reajuste exige as datas das faltas` (as datas ainda não existem no snapshot).
- **VT:** desconto = menor entre o custo do VT e 6% do salário-base proporcional, ambos proporcionais aos dias com benefício (dias aplicáveis ao vínculo − faltas injustificadas). Não existe desconto manual de VT (removido em 2026-12-09).
- **Benefício:** valor × dias com benefício ÷ dias úteis do mês.
- **Pensão:** campo `pencao` do mestre (nome real, cifrado com AAD). `FIXO` = valor; `PERCENTUAL` = bps sobre (base INSS − INSS). Entra como dedução legal do IRRF, junto com INSS e dependentes; pensão que zera a base do IRRF deixa IRRF 0.
- **Líquido negativo:** não lança erro. `comporLinha` devolve o valor real (negativo) e o aviso `liquido negativo`. **Quem deve impedir fechar competência com linha assim é a task 11** (fechamento; ainda não implementado — a nota original dizia "task 10", mas fechar competência é da task 11 no plano).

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

**Tratamentos novos (verbas.ts):** `ABONO_FERIAS` indenizatório; `AFASTAMENTO_EMPRESA` remuneratório; `SALARIO_MATERNIDADE` remuneratório e compensável. `INDENIZADO` e `ESTORNO_FOLHA` seguem bloqueados (tasks 9 e 11).

**Pendências em aberto (decisão do dono ou contador):** VT e benefício continuam descontados em dias de férias e afastamento (regra atual de dias com benefício); `PERICULOSIDADE` em dias de afastamento; contagem de faltas do aquisitivo em dias corridos; saldo de dias de gozo entre meses; pontes entram no DSR.

## 10-C. Orquestração do cálculo e adiantamentos (task 10)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `POST /folha/competencias/:id/calcular` | — | 201 `{ linhas, recalculei }`; audita REGISTROU `CompetenciaFolha:<id>` e REGISTROU `FolhaLinha` |
| `GET /folha/competencias/:id/linhas` | — | 200 `{ competenciaId, estado, linhas }`; audita LEU `FolhaLinha` |
| `POST /folha/competencias/:id/adiantamentos` | `{ vinculoId, valorCentavos, diaPlanejado? }` | 201 recibo `{ id, competenciaId, vinculoId, valor, diaPlanejado }`; audita CRIOU `AdiantamentoFolha:<id>` |

**Calcular exige CONSOLIDADA ou CALCULADA** (409 `transicao invalida` nos demais estados) e trava a competência (`FOR NO KEY UPDATE`) durante a transação. Antes de compor, todo snapshot precisa estar sem `pendencias` (422 `snapshot de folha com pendencias`) — a tarefa 9 previa esse bloqueio. A partir daí a linha de cada vínculo é montada com leituras do próprio vínculo consolidado: dias úteis da jornada e feriados do mês (a mesma escala usada na consolidação — se divergirem do `diasUteisMes` do snapshot, o motor rejeita e a competência não muda), vigências salariais decifradas que tocam o mês, parâmetros e deduções cifradas do mestre, convenção resolvida pelo `ConvencoesService.resolver`, dependentes vigentes (Irrf e salário-família) e a soma dos adiantamentos da competência. Regra alguma roda aqui: quem compõe é `comporLinha` de `regras/deducoes.ts`.

**Fail-closed:** qualquer erro de fonte ou de regra derruba o lote inteiro com 422 (mensagem em snake_case da regra, sem dado de usuário) e a competência mantém o estado anterior. Nada de escrita parcial.

**Recalcular substitui:** apaga `FolhaVerba` e `FolhaLinha` da competência e regrava (o papel `praxis_rh_app` não tem UPDATE nessas tabelas). `recalculei: true` sinaliza que o estado já era CALCULADA. A competência vira CALCULADA mesmo com zero linhas (empresa sem vínculo no mês).

**Linhas gravadas:** `FolhaLinha` guarda `liquido`, `baseInss`, `baseIrrf`, `baseFgts`, `avisos` (array) e `calculadaEm`; `liquido` pode ser negativo (aviso do contrato; quem impede o fechamento é a task 11). Cada `FolhaVerba` grava `tratamento` como snapshot do catálogo no momento do cálculo — leitura futura mostra o que valeu no cálculo, não o catálogo de hoje. `GET /linhas` devolve por vínculo em ordem de `vinculoId`, verbas em ordem `evento, codigo`.

**Adiantamentos:** só em CONSOLIDADA ou CALCULADA (a mesma trava do calcular; ABERTA e FECHADA dão 409). Não mexe em linha existente: entra na próxima composição via `adiantamentosCentavos`. `diaPlanejado` é dia civil válido opcional (422 `dia planejado invalido`). Sem rota de apagar: erro se compensa com outro lançamento.

**Desvios da task 10:** (a) o plano citava `MestresService.salarioNaCompetencia` — o service chama leituras diretas e decifradas por vínculo (mesmas AADs) para não consultar por campo solto; (b) `AdiantamentoFolha` entrou na lista fechada de recursos de auditoria (o plano só citava `FolhaLinha`) porque o POST cria registro próprio; (c) `FolhaVerba` não é recurso auditável separado — é parte da linha.

## 11. Próximas tarefas da fase A (este arquivo cresce com elas)

Motor de 13º/rescisão (task 9), fechamento (task 11), holerite em PDF (12), exportações (14) — cada uma documenta suas rotas aqui. Orquestração do cálculo e adiantamentos (task 10) documentada em 10-C.
