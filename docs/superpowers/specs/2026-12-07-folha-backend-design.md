# Folha de Pagamento (módulo `FOLHA`) — design do backend

- Data: 2026-12-07
- Status: **RASCUNHO — aguardando aprovação final do dono.** Nenhum código foi escrito. Em 2026-12-07 o dono pediu a inclusão dos itens 1 a 11 da conversa (regras de cálculo 1–5 na fase A; recursos 6–11 na fase B) — incluídos abaixo.
- Recorte: **só backend**. As telas (painel do DP e área do colaborador) serão planejadas depois; a API nasce antes delas.

## 1. Intento e porquê

O praxis.rh é um **sistema geral de RH para empresas** (correção de posicionamento do dono, 2026-12-07 — não um sistema de escritório contábil): modular, o Starter Pack (Início, Admissões, Empresas, Pessoas, Ponto, Ausências e Lembretes) é o produto; Folha e DP são pacotes opcionais assináveis pela empresa, ativados por flag, tudo dentro do produto no subdomínio `rh.praxishq.com.br` (domínio registrado pelo dono em 2026-12-07). O multi-tenant que já existe (um "Escritório" com várias "Empresas-Cliente") continua como capacidade estrutural — a empresa direta é o caso de uma empresa com uma única empresa registrada, e perfis que gerenciam várias (consultoria, contabilidade, grupo de empresas) ganham isso de graça sem serem a hipótese do produto. A Folha resolve a falha fatal da validação ("o dado não chega ao sistema de folha sem redigitar"): a empresa calcula a folha no mesmo lugar onde fez a admissão, lançou o ponto e geriu as pessoas — e exporta para onde precisar (ERP, sistema do contador externo, planilha).

A praxis **não movimenta dinheiro em nenhum ponto**. Ele calcula e emite documentos (holerite, arquivo de exportação e, na fase final, eventos do eSocial que geram guias pagas fora, no banco). Nada de integração bancária, PIX, débito em conta ou custódia de valor.

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- Motor de cálculo CLT completo e determinístico: folha mensal, horas extras e adicionais com DSR, insalubridade/periculosidade, faltas, férias com 1/3, 13º salário, rescisão com projeções, pró-labore fora (v1 é empregado CLT).
- Tabelas legais como **dado versionado** (INSS, IRRF, salário-família, teto), nunca código: tabela nova do ano é migration + seed, sem tocar no motor.
- Consolidação mensal do Ponto → insumo do cálculo, com conferência do analista antes do fechamento.
- Holerite (JSON + PDF determinístico), relatório de custos por empresa-cliente e exportação canônica (JSON + CSV) para o sistema contábil.
- LGPD e segurança no padrão do projeto: salário e dependentes cifrados, auditoria, RLS.

**Não-objetivos (v1)**
- Qualquer movimento de dinheiro, guia paga dentro do app, conciliação bancária.
- eSocial/certificado digital: ficam na **fase C** do plano, não na A.
- Domínio de colaborador autônomo/MEI, estagiário sem vínculo CLT, trabalhador avulso.
- Envio de holerite por e-mail/WhatsApp (a área do colaborador é fase B e as telas são projeto próprio).
- REP ou ponto homologado: o Ponto continua gerencial; a Folha calcula HE a partir de parâmetros, não de lei de ponto.
- Fora do escopo por decisão registrada (2026-12-07): empréstimo consignado (exige banco — é dinheiro), integração real de benefícios com fornecedor (VA/VT de cartão é contrato de terceiros; a v1 fica no desconto parametrizado), folha de órgão público, rural/FUNRURAL, diretor estatutário, e saldo real do FGTS via extrato da Caixa (entra quando houver eSocial).

**Anti-objetivos**
- Calcular folha "mais ou menos" e o analista acertar à mão: o motor ou é exato ou bloqueia com regra clara.
- Virar "mais um DP completo" com e-Social de tudo na primeira entrega.

## 3. Fronteiras com os módulos existentes

- `FERIAS` continua só validando e informando (contrato atual); quem calcula pagamento de férias (1/3, proventos, projeção em aviso) é a `FOLHA`. A FERIAS fornece as datas de gozo; a FOLHA consome.
- `PONTO` continua gerencial e sem percentual. A FOLHA define os parâmetros por vínculo (% HE 50/100, % adicional noturno, janela do noturno, regra de DSR, limite de horas) e calcula sobre o consolidado.
- `PESSOAS` é a fonte de identidade (pessoa, CPF cifrado, vínculo ativo). A FOLHA nunca duplica nome/CPF: referencia `vinculoId` e decifra pelo serviço de pessoas.
- Módulo desligado = contrato herdado: `FOLHA` entra em `MODULOS` com dependência `FOLHA → PESSOAS`, fora de `MODULOS_NA_CRIACAO` (assinatura liga depois), guardas `@RequerModulo('FOLHA')`, respostas 403 e campos nulos como FERIAS/PONTO já fazem.

## 4. Restrições

- Arquitetura atual: NestJS + Prisma + Postgres com RLS e grants por coluna; Angular no mesmo produto. Clean Architecture/SOLID são regra do dono.
- Criptografia própria do projeto (`v1.` + AAD `tabela|coluna|id|escritorioId`): salário, dependentes, pensão e dados bancários **informativos** de destino entram cifrados.
- Máquina fraca para testes (padrão atual: um arquivo por vez, prefixo leve).
- Máquina fiscal: datas em `America/Sao_Paulo` como no resto do app; competência é `AAAA-MM`.

## 5. Abordagens consideradas

1. **Serviço de folha separado (microsserviço com banco próprio)** — rejeitada: o motivo original (subdomínio próprio) caiu; custo de auth entre serviços, duas bases e dois deploys num VPS pequeno não melhora nada do que importa (o cálculo), e quebra a transação única do fechamento com auditoria.
2. **Módulo comum dentro do monolito (importando Prisma no domínio)** — rejeitada: é o caminho rápido, mas amanhã não dá para extrair, testar o cálculo isolado ou provar exatidão com golden tests baratos.
3. **Escolhida — módulo no monolito com núcleo de cálculo isolado do banco:** pasta `backend/src/folha/` onde o domínio de cálculo é TypeScript puro (sem Prisma, sem Nest, sem `Date` fora do relógio injetado); aplicação orquestra (consolidar, calcular, fechar, auditar) por portas; persistência e PDF são adaptadores. Um serviço separado no futuro é extração, não reescrita. Custo: disciplina de camada que o projeto já cobra.

## 6. Domínio (o que é calculado)

**Cadastros por vínculo (mestre de folha)** — um por `vinculoId`: CBO, sindicato/convenção, regime de jornada (horas mensais, escala), salário (valores e data de vigência — histórico por competência), parâmetros de HE/noturno/DSR, dependentes (tipo, data, valor quando aplicável), pensão (% ou fixo), benefícios com desconto do empregado (VT, VR coparticipação — valor fixo, sem fornecedor), dados de destino do pagamento (banco/agência/conta, **informativos e cifrados**, só saem na exportação), regime tributário da empresa (Simples ou não — vem da Empresa-Cliente, via campo novo).

**Competência** — `AAAA-MM` por empresa-cliente: `ABERTA → CONSOLIDADA → CALCULADA → FECHADA`.
- Consolidada: fotografia do Ponto do período por vínculo (horas trabalhadas, faltas com/sem atestado, atrasos, banco de horas, DSR apurado) + parâmetros vigentes; o analista confere e pode corrigir lançamento por lançamento antes de calcular. Recalcular depois de calcular é permitido enquanto não fecha (gera nova tentativa, anterior fica na auditoria).
- Fechada: imutável. Reabrir exige ação explícita `REABRIR` com motivo, auditoria pesada e numeração de recálculo; retificação de competência fechada segue regra própria (folha suplementar/estorno) definida na fase A.

**Proventos (v1)**: salário-base (conforme consolidado), HE 50%, HE 100%, adicional noturno + hora noturna reduzida (parâmetro), insalubridade/periculosidade (% do salário mínimo ou do salário, pelo cadastro), DSR sobre variáveis, média de variáveis em férias/13º, aviso prévio indenizado (projeção), férias com 1/3 constitucional **e abono de férias** (item 1: quem teve menos de 120 ausenças no período aquisitivo não sofre o desconto no 1/3 — o consolidado do Ponto/Ausências já dá o dado).
**Deduções (v1)**: INSS progressivo, IRRF, dependentes (dedução IRRF e salário-família quando elegível), pensão alimentícia, **faltas injustificadas com reflexos** (item 3: desconta dia + DSR, e afeta a projeção de férias na rescisão), benefício com coparticipação **suspenso nos dias de falta injustificada** (item 4), vale-transporte com desconto limitado a 6% do salário-base e **também suspenso nos dias de falta** (item 4), adiantamentos autorizados.
**Adiantamento salarial (item 5)**: pago no dia combinado (convenção define 10/15), registrado como adiantamento da competência — não é rubrica nova: abate o líquido a pagar no fechamento e é a base do "adiantamento de 13º" do colaborador (fase B).
**Adoecimento e maternidade (item 2)**: do 16º dia de benefício INSS em diante a empresa não paga salário (declara o afastado; nos 15 primeiros dias paga a empresa), maternidade de ~120 dias com pagamento pelo INSS e compensação pela empresa. A FOLHA recebe o afastamento do DP (nascido do atestado que Ausências já guarda) com datas do benefício, trata o mês cindido (parte empresa + parte benefício, cada uma na sua base de INSS/FGTS) e bloqueia a linha de salário no período coberto. Regra exata de cindimento/compensação sai na fase A com golden test próprio.
**Empresariais (apurados, não pagos)**: FGTS 8% mensal + rescisório; multa 40% (calculada como valor, a guia é FGTS Digital fora); CPP patronal 20% + RAT (grau de risco × FAP) quando a empresa não é Simples (Simples: CPP zero na folha).
**13º**: accrual mensal automático por vínculo; 1ª parcela (adiantamento) e 2ª (com IRRF) como eventos próprios ligados à competência; se o vínculo pediu adiantamento de 13º (fase B), o cálculo do líquido da competência já abate o adiantado.
**Rescisão**: tipos (sem justa causa, justa causa, pedido, indireta fora da v1), aviso (trabalhado/indenizado e projeção de aviso que projeta férias/13º), férias vencidas + proporcionais + projeção, 13º proporcional + projeção, IRRF somente sobre tributáveis (indenizagens fora), base do FGTS rescisório e multa (valor), TRD/DAE emitidos fora.

Cada verba carrega **tratamento tributário declarado** (tributável INSS, tributável IRRF, base FGTS, indenizável) — é o que torna o motor auditável e o relatório de custos correto.

## 7. Tabelas legais como dado

- Estrutura: `TabelaLegais` com vigência (`de`/`ate`), tipo (`INSS`, `IRRF_MENSAL`, `SALARIO_FAMILIA`, `TETO`, `MINIMO`, `PIS`?), faixas (limite, alíquota, parcela a deduzir) e parâmetros extras (o redutor da Lei 15.270 entra como regra parametrizada do tipo IRRF_MENSAL). O motor recebe a tabela **resolvida pela competência**, nunca consulta o banco.
- Seed da fase A, conferido em fonte oficial (regra do projeto: número fiscal sem fonte não entra):
  - **INSS 2026** (Portaria Interministerial MPS/MF 13/2026, vigente desde 01/2026): mínimo R$ 1.621,00; teto R$ 8.475,55. Faixas: 7,5% até 1.621,00; 9% de 1.621,01 a 2.902,84 (deduzir 24,32); 12% de 2.902,85 a 4.354,27 (deduzir 111,40); 14% de 4.354,28 a 8.475,55 (deduzir 198,49).
  - **IRRF mensal 2026**: tabela progressiva vigente (isento até 2.428,80) **mais** o redutor da Lei 15.270/2025 (vigente desde 01/2026): zera o imposto até R$ 5.000 de rendimento tributável; entre 5.000,01 e 7.350,00 aplica redução decrescente; acima de 7.350,00 nada. As faixas, deduções por dependente e o coeficiente exato do redutor **serão semeados da publicação oficial da RFB antes do primeiro seed** (fontes secundárias divergem em centavos).
  - Salário-família, salário mínimo 2027 e teto 2027: entradas de migration no começo de cada ano, com teste que falha se a competência cair em ano sem tabela ("sem tabela" nunca pode virar cálculo silencioso).

## 8. Convenções coletivas

Sem convenção o cálculo está errado para quase qualquer sindicato, e manter milhares de cláusulas não é viável no início. Modelo v1: a **convenção é um conjunto nomeado de parâmetros por empresa-cliente/sindicato** (piso, % HE com o que passou dos limites legais, adicionais, prazo de aviso maior, licenças extras), com vigência, texto de origem anexado (upload comum do app) e edição pelo analista; o vínculo referencia a convenção, e o cálculo usa os parâmetros dela sobrepondo os legais quando mais benéficos (regra de confrontação mínima registrada, sem "parser" de cláusula).

**Em aberto com o dono**: como populamos as convenções (digitação da empresa/contador? importação de um modelo pago de tabelas? começar pelas categorias das empresas piloto?). Decisão não bloqueia o plano: o modelo de dados comporta as três. A fase B generaliza isto no **catálogo de rubricas configurável** (item 11: rubrica com fórmula parametrizada por empresa/convenção), mesma mecânica das tabelas como dado.

## 9. API (esboço — contrato completo nasce no plano da fase A)

- `GET/PUT /folha/mestres/:vinculoId` — cadastro do vínculo (cifra no service, auditoria).
- `GET /folha/competencias?empresaClienteId&ano` / `POST /folha/competencias/:id/consolidar` / `POST .../calcular` / `POST .../fechar` / `POST .../reabrir`.
- `GET /folha/competencias/:id/linhas` — por empregado, com verbas; `GET /folha/linhas/:id/holerite` (JSON; PDF por `?formato=pdf`).
- `POST /folha/rescisoes/simular` e registro da rescisão (ligada à Pessoa/Vínculo; o desligamento em si continua em Pessoas, a FOLHA só calcula).
- `GET /folha/decimo-terceiro/progressao?empresaClienteId` e eventos de parcela.
- `GET /folha/empresas/:id/custos?ano` (verbas + empresariais).
- `POST /folha/exportacao` — JSON canônico + CSV (mesmo regime de limite por usuário e auditoria da exportação da admissão). Formato-alvo (ERP da empresa, sistema do contador, planilha?) é decisão aberta do dono.
- Área do colaborador (fase B): rotas `/folha/area/...` com token de curta duração no padrão dos links do candidato — telas depois.
- Erros no padrão do projeto: 400 formato, 422 regra de negócio, 404 genérico entre escritórios, texto fixo sem eco de dado, módulo desligado 403, tudo com `escritorioId` em toda consulta.

## 10. Segurança e LGPD

- Cifra com AAD canônico: salário (por competência? — decisão do builder: valor histórico na linha da folha já é snapshot; cifra o mestre), dependentes, pensão, banco/agência/conta, conta do FGTS quando existir. Auditoria `LEU` ao abrir holerite de terceiro; `ALTEROU`, `FECHOU`, `REABRIU` nos mutantes.
- RLS e grants por coluna no padrão atual; nenhum segredo no log; holerite exportado/PDF tem a mesma nota de guarda do CSV da admissão (arquivo fora do sistema não tem como o app proteger).
- Retenção dos dados de folha e papel (operadora vs. controladora do escritório/empresa) **em aberto com o dono** — igual ao resto do produto hoje.

## 11. Testes (onde mora a robustez)

- **Golden tests do motor**: cenários reais com valores de referência (mínimo, teto, cruzamentos de faixa, redutor IRRF 5.000/7.350, dependentes, HE 50/100 com DSR, noturno, férias com 1/3 com e sem abono (120 ausenças), cindimento de mês com benefício INSS/maternidade, falta com reflexo em DSR e suspensão de VT, VT acima de 6% cortado, adiantamento abatendo o líquido, 13º com adiantamento, rescisão com projeção) — tabela injetada, sem banco.
- **Property tests**: líquido = proventos − deduções; INSS nunca acima do teto; nenhum item negativo onde não pode; determinismo (mesma entrada, mesma saída).
- e2e com banco descartável: fluxo consolidar → calcular → fechar → holerite → exportar, isolamento entre escritórios, recálculo com auditoria, módulo desligado.
- Mutantes no motor como gate padrão do repo (fase A).
- "Sem dinheiro": scan/CI asserts — nenhum artefato de pagamento dentro do app (nenhum QR PIX, nenhum código de barras gerado por nós).

## 12. Fases

- **A — motor e fechamento (backend útil)**: flag, mestre, competência + estados, consolidação do Ponto, cálculo completo com tabelas 2026 — incluindo os itens do domínio: **abono de férias (1), cindimento de afastamento INSS/maternidade (2), reflexos de falta injustificada (3), suspensão de VT/benefício nos dias de falta e teto de 6% (4), adiantamento salarial (5)** —, holerite JSON/PDF, rescisão/13º, exportação canônica. Entrega: DP calcula e confere via API/CLI; CSV/JSON pronto para o sistema contábil.
- **B — colaborador, integração e regras como dado**: API da área do colaborador (holerite, informes) e **solicitações com aprovação no padrão pedido/decisão dos Ausências — adiantamento, dependentes, dados bancários, atestado (6)**; **confirmação de recebimento do holerite com data e origem registradas (7)**; **informe de rendimentos anual (8)**; **calendário de obrigações como fonte de pendência do Início — FGTS dia 20, DCTFWeb, aviso de férias 30 dias, homologação sindical (9)**; **alokador de custos: centro de custo, rateio multi-empresa no mês e caminho contábil/arquivo para o sistema contábil (10)**; **catálogo de rubricas configurável por empresa/convenção (11), mesma mecânica "regra como dado" das tabelas**; ganchos no Início/Painel (pendência "folha do mês não fechada"), integração com o fechamento de férias. Telas planejadas em projeto próprio.
- **C — obrigações**: eSocial (S-1000/1005/1010/1020/2200/2205/2206/2210/2220/2230/2240/2299/1200/1210/2500/2501), certificado (A1/A3), transmissão e reconciliação de retorno, DCTFWeb/CRF e FGTS Digital como documentos apurados (pagamento sempre fora; mensal do FGTS Digital vence dia 20 do mês seguinte, rescisório em até 10 dias — dados conferidos em 2026-12-07). Fase condicionada a decisão do dono sobre certificado e papel de operadora.

## 13. Decisões em aberto com o dono

1. Formato da exportação (ERP da empresa, sistema do contador — ex. Domínio JIT —, ou planilha) — muda o adaptador da fase A.
2. Como popular convenções coletivas (digitação, importação, categoria piloto).
3. eSocial na fase C: transmite com certificado do cliente (operadora técnica) ou só gera arquivos prontos?
4. Área do colaborador: autenticação por link (padrão do candidato) ou conta própria depois.
5. Inclui benefícios com fornecedor (VA/VR) no escopo do mestre, ou só valor de desconto manual na v1 (proposta: manual).
6. Preço/pacote da assinatura é comercial, fora do código: a flag é ligada pelo comando de escritório como hoje.

## 14. Deixado ao builder (no plano da fase A)

Formato exato da tabela no banco; lib de PDF (determinística, testável); layout do CSV/JSON canônico; granularidade das tabelas de verba (catálogo fechado v1); como a folha trata vínculo que mudou de salário na competência (proposta: histórico por vigência já no mestre).
