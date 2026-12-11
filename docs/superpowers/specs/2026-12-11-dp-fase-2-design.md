# DP Fase 2 — Saúde Ocupacional (bloco C) + sobras da fase 1

- Data: 2026-12-11
- Status: **rascunho para aprovação do dono.** Caminho aprovado em conversa (2026-12-11): bloco C inteiro numa fase só, incluindo as sobras da fase 1 que o C puxa.
- Pais: design-mãe `docs/superpowers/specs/2026-12-07-dp-backend-design.md` (blocos C, H, E, G, D, B) e fase 1 executada (`docs/superpowers/plans/2026-12-10-dp-fase-1.md`, contrato `docs/CONTRATO-DP.md`).

## 1. Intento e porquê

A fase 1 dá ao DP o afastamento e o checklist. A fase 2 fecha o buraco de multa mais caro da literatura (ASO R$ 1.436–4.025 por empregado; CAT R$ 1.621–8.475): **saúde ocupacional sem memória** — exames que vencem sem ninguém lembrar, vencimento que cai dentro de férias/afastamento e "some", afastamento que termina sem ASO de retorno agendado, CAT sem prazo. Quem opera DP não quer cálculo — quer que o prazo corra sozinho, o vencimento adiado tenha causa registrada, e a pendência chegue no motor 18 com o caminho do conserto.

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos (desta fase)**
- `Aso` por vínculo com tipo fechado, validade calculada por **tabela como dado** (NR-7), anexo real no armazenamento do repo.
- `TabelaPeriodicidade` global (seed NR-7, SELECT-only ao app, igual `TabelaPrazoAfastamento`) + override por empresa com responsável e vigência registrados.
- **Postergação derivada**: vencimento durante férias/afastamento desloca para o retorno **com a causa registrada** — a pendência espera, nunca some.
- **ASO de retorno** derivado do D: afastamento ≥30 dias encerrado agenda ASO para o primeiro dia de volta.
- `CAT`: registro com prazo no **1º dia útil** (motor puro, calendário como dado), estado de envio, coerência com afastamento de acidente.
- `PgrResumo` por empresa/função (nível de risco, agentes) — dado que o S-2240 vai precisar.
- Pendências novas no motor 18: `ASO_VENCENDO`, `ASO_RETORNO`, `CAT_PRAZO`, `AUSENCIA_EM_FERIAS`.
- **Sobras da fase 1**: rota de encerramento `PATCH /dp/afastamentos/:id/fim` e **bloqueio duro** férias↔afastamento↔atestado.
- Relatórios: ativos sem ASO válido; ASOs vencendo (janelas 30/15/7).

**Não-objetivos**
- Emitir ASO/laudo/PGR (quem faz é a clínica; o DP registra e lembra). Assinatura digital do override (fase 5 — aqui só registra quem assumiu).
- Calendário de feriados reais (não existe no repo; vem com o bloco E). Até lá, 1º dia útil = seg–sex + feriados **como dado** na regra.
- Templates de checklist de férias/afastamento/desligamento — ficam com o bloco que os consome (E/G e H). ASO de retorno é **regra do C**, não workflow.
- Motor de agendamento com estado persistido — tudo derivado na leitura (padrão da fase 1).
- Dinheiro (fronteira herdada), eSocial, telas.

**Anti-objetivos**
- Spam: sem ASO válido é **relatório**, não pendência individual; pendência só nos três gatilhos com prazo.
- Coluna que apodrece: nenhum `vencido`/`adiadoPara` persistido.

## 3. Restrições

- LGPD: ASO/CAT/Pgr = dado sensível — campos de conteúdo **cifrados** com AAD canônico `tabela|coluna|id|escritorioId` (padrão `campos-afastamento.ts`), leitura decifrada audita `LEU`, `Cache-Control: no-store`, rotas ADMIN/ANALISTA. **CID/diagnóstico nunca** — `contemConteudoClinico` se aplica a todo texto livre novo (natureza da CAT, agentes do PGR, observação do ASO); DTOs não têm campo clínico (guarda de varredura se estende aos DTOs novos).
- Nada de `src/folha` é tocado. `src/ferias` é tocado **só nos choke points do bloqueio** (5.8: criar, redatarem `atualizar`, e `aprovar` do fluxo de pedidos) — a regra vem pura do DP, o FERIAS só a consulta; com DP desligado ou sem linha, comportamento inalterado.
- Motor 18 intocado: origens novas = classes novas + CHECK `origem` ampliado.
- Datas em `@db.Date`, relógio injetado, dia de referência `hojeEmSaoPaulo`. Migrations acima de `20261216105000`, padrão da casa (CHECK inline → índices → FK compostas → REVOKE+GRANT mínimo com UPDATE por coluna → RLS ENABLE+FORCE).

## 4. Como — caminho escolhido e alternativa descartada

**Escolhido**: estender `src/dp/` no padrão da fase 1 — regras puras em `src/dp/regras/`, serviços `TenantPrismaService.run` + auditoria, tabelas no padrão RLS/grants, anexo reusando `Arquivo`/`ArmazenamentoDocumento` (POSTGRES/MinIO), override/PGR/CAT com escrita pela API, periodicidade global SELECT-only. **Porquê**: é o único caminho que mantém as guardas da fase 1 verdadeiras (sem-dinheiro, sem-CID, RLS, derivado-nunca-coluna) sem inventar motor novo.

**Descartados**: estado de validade persistido (apodrece; a fase 1 provou o derivado); módulo `SST` separado (spec-mãe fixa: DP é dono); checklist genérico para retorno (proibido pela spec-mãe — "o motor conhece 4 gatilhos concretos").

## 5. Desenho

### 5.1 Encerramento de afastamento

`PATCH /dp/afastamentos/:id/fim` `{fim: 'AAAA-MM-DD'}` → 200 com objeto atualizado. Validation: `fim >= inicio` (CHECK já existe), não pode sobrepor afastamento **seguinte** do vínculo (mesma regra pura de concomitância do `criar`), idempotência não — fechar de novo = 409 `afastamento ja encerrado`. Advisory lock por vínculo; `atualizadoEm` atualiza; auditoria `ALTEROU Afastamento`. Grants da fase 1 já cobrem (`UPDATE (fim, atualizadoEm)`).

### 5.2 `Aso`

- Colunas: `id, escritorioId, empresaClienteId, vinculoId` (FKs compostas do padrão `Afastamento`), `tipo` (`ADMISSIONAL|PERIODICO|RETORNO|MUDANCA_RISCO|DEMISSIONAL`, CHECK, **texto liso** — tipo não é conteúdo clínico), `realizadaEm @db.Date`, `resultado` **cifrada** (`APTO|INAPTO` — enum cifrado, APTO não precisa de data além de `realizadaEm`; `INAPTO` não ganha campo clínico nenhum), `emissor` **cifrada** (nome da clínica), `observacao` **cifrada** ≤300 opcional (guarda clínica), `arquivoId` FK → `Arquivo` RESTRICT, opcional, `criadoPorId/criadoEm`.
- Rotas: `POST /dp/asos`, `GET /dp/asos?vinculoId=&tipo=&janela=30|15|7` (janela = só os semeadores com vencimento dentro dela, já com postergação aplicada), `GET /dp/asos/:id`, `POST /dp/asos/:id/anexo` + `GET /dp/asos/:id/anexo` no **mesmo padrão de transporte dos documentos de admissão** (o plano adota o formato que `src/admissoes` já usa; nada de multipart novo se o repo não tem).
- **Correção por append** (decisão registrada — a ASO errada é o erro mais comum do analista digitando papel, e a tabela é imutável): `corrigindoId` (FK auto RESTRICT opcional). Uma ASO com `corrigindoId` **invalida** a apontada para toda derivação (relógio, pendências, relatórios) e vale em seu lugar; auditoria nos dois (`CRIOU` da nova + `ALTEROU` da corrigida). Sem UPDATE, sem DELETE — a imutabilidade resiste porque corrigir também é append. Rota: o próprio `POST /dp/asos` com `corrigindoId` (ADMIN).
- Validade **não é coluna**: `GET` devolve `venceEm` e `adiadoPara`+`causaAdiamento` (`FERIAS|AFASTAMENTO` + id do evento) calculados pela regra 5.4.

### 5.3 `TabelaPeriodicidade` (global) + override

- Global, seed nesta migration, SELECT-only ao app, CHECK `codigo IN ('PERIODICO_PADRAO','PERIODICO_EXPOSTO')`, colunas `codigo, descricao, mesesValidade SMALLINT>0`: `PERIODICO_PADRAO` = 24 meses; `PERIODICO_EXPOSTO` = 12 meses.
- `PeriodicidadeOverride` (tenant, RLS, escrita ADMIN por API): `empresaClienteId`, `codigo` (qual linha da tabela passa a valer), `vigenteDesde @db.Date`, `assinadoPorId`, `assinadoEm` — o "assinado pelo responsável" da spec é **registro** (responsável + data), assinatura digital é fase 5. Unique por `(escritorioId, empresaClienteId, vigenteDesde)`; a regra escolhe o override vigente mais recente ≤ data-base.
- Critério de escolha entre PADRÃO/EXPOSTO: override; sem override, `PERIODICO_PADRAO`. O PGR (`5.6`) é onde a exposição **aparece** para o analista decidir o override — a regra não lê PGR sozinho (decisão do builder, registrada).

### 5.4 Motor puro de validade (`src/dp/regras/validade.ts`)

Entradas como dado: série de ASOs **válidas** (não corrigidas) do vínculo, linhas de periodicidade + override vigente, períodos de férias gozada e de afastamento (aberto ou fechado, **com a espécie decifrada pelo serviço** — entra na regra como dado), `hoje`. Saídas derivadas por vínculo:
- `vencimentoEfetivo`: o relógio da periodicidade é semeado pela ASO mais recente **entre `ADMISSIONAL`, `PERIODICO` e `MUDANCA_RISCO`** + meses → data (decisão registrada: é assim que NR-7 opera — o admissional de hoje é o vencimento de daqui a 24 meses; `RETORNO` e `DEMISSIONAL` NÃO semeiam). Se cai dentro de período de férias/afastamento, **desloca para o primeiro dia após o fim do período** (encadeados férias→afastamento deslocam uma vez, para o fim da cadeia) devolvendo `causaAdiamento`. A postergação vale para **qualquer** afastamento.
- `retornoPendente`: afastamento **encerrado** com espécie `AUXILIO_DOENCA` ou `ACIDENTE_TRABALHO` e `(fim - inicio) + 1 >= 30` dias corridos → ASO tipo `RETORNO` exigido em `fim + 1 dia`; satisfeito por ASO `RETORNO` com `realizadaEm >= inicio do retorno`; encadeado por novo afastamento → recalcula para o novo retorno (decisão registrada: NR-7 amarra o ASO de retorno a afastamento por doença/acidente; `MATERNIDADE`/`OUTRA` **não** geram pendência — gerar para toda licença-maternidade seria o spam que o anti-objetivo combate. Confirmar com contador na fase 0 em paralelo).
- `semAsoValido`: vínculo ativo sem nenhuma ASO semeadora cobrindo a data (relatório; não gera pendência).
- Golden com relógio injetado: NR-7 semeado por admissional; postergação em férias, em afastamento, em cadeia férias→afastamento; retorno 29d não dispara, 30d dispara; **maternidade de 120d não dispara retorno mas postaerga vencimento**; ASO tirado no dia do retorno satisfez; ASO corrigida não semeia.

### 5.5 `Cat`

- Colunas: FKs do padrão + `ocorridoEm TIMESTAMP`, `tipo` (`TRABALHO|TRAJE|DOENCA_OCUPACIONAL`, CHECK), `natureza` **cifrada** ≤300 (descrição do evento, guarda clínica — sem CID), `afastamentoId` FK SET NULL opcional (coerência), `enviadoEm TIMESTAMP` nulo = não transmitida, `criadoPorId/Em`.
- `POST /dp/cats`, `GET /dp/cats?estado=aberta|enviada`, `POST /dp/cats/:id/enviar` (grava `enviadoEm`, audita `ALTEROU Cat` — quem transmite lá fora marca aqui; DP não transmite). Coerência (decisão registrada): `GET /dp/afastamentos` ganha campo **por linha** `alertaCat: boolean` — acorda só para espécie `ACIDENTE_TRABALHO` aberta **sem CAT ligada a ele e sem CAT nenhuma do vínculo nos últimos 30 dias** (a janela salva o falso positivo de CAT legítima não-linkada; `alertaCat` é aditivo ao shape da fase 1, guardas continuam válidas).
- Prazo: motor puro `proximoDiaUtil(ocorrido, feriados: string[])` = próximo dia útil **estrito** (seg–sex; feriados vazios por padrão — calendário real vem com o E). Golden com virada de fim de semana. `enviar` não é bloqueado pelo prazo — pendência cobra, não interdita (padrão da fase 1).

### 5.6 `PgrResumo`

`empresaClienteId` (+`cargo` texto opcional — função), `risco` enum texto `GRAU_1..GRAU_4` (CHECK, nunca numérico — guarda sem-dinheiro), `agentes` **cifrada** (lista textual curta; guarda clínica). `GET /dp/pgr/:empresa`, `POST/PATCH /dp/pgr/:empresa` (ADMIN; `ALTEROU` auditado; `LEU` na leitura com conteúdo decifrado).

### 5.7 Pendências no motor 18 (4 origens)

| Origem | Chave | Dispara quando |
| --- | --- | --- |
| `ASO_VENCENDO` | `ASOVENC:{asoId}:{venceEm}` | validade efetiva (pós-postergação) do relógio semeador a ≤30 dias ou vencida |
| `ASO_RETORNO` | `ASORET:{afastamentoId}` | retorno pendente (5.4) sem ASO RETORNO satisfatório |
| `CAT_PRAZO` | `CATPRAZO:{catId}` | CAT sem `enviadoEm` e `hoje <= proximoDiaUtil(ocorrido)` |
| `AUSENCIA_EM_FERIAS` | `AUSEMFER:{ausenciaId}` | atestado/licença sobrepondo férias em gozo (5.8c) |

Fontes puras como as da fase 1 (só com DP ligado; `ASO_*` e `CAT_PRAZO` varrem teto 200 → `completa=false` ao estourar). Títulos com o caminho do conserto no padrão (`ASO periodico vence em DD/MM/AAAA (adiado de ...: ferias)` / `Retorno de afastamento: agende ASO de retorno` / `CAT a enviar ate DD/MM/AAAA`). Migration amplia CHECK `origem` (drop+add, nomes explícitos).

### 5.8 Bloqueios duros (todos os choke points, nos dois sentidos)

Regra pura exportada pelo DP (`src/dp/regras/bloqueios.ts`): recebe período+tipo candidatos e o estado do vínculo (afastamentos, férias/licenças) e responde. Os quatro pontos de escrita são cobertos — em `POST /ausencias` (`criar`), no `atualizar` de período, no `aprovar` dos pedidos-ausencia (a PEDIDA passa, a **aprovação** é barrada se o conflito abriu no meio), e no lado DP (`POST /dp/afastamentos`, `prorrogar`, `PATCH .../fim`) contra **férias PREVISTA ou em gozo** (decisão registrada: afastamento sobre férias agendadas é 409 com a mensagem mandando cancelar/redatar as férias primeiro — inventar fluxo de "férias suspensas" é projeto novo, não fase 2):
- **(a)** criar/redatar/aprovar **férias** sobrepondo afastamento aberto ou com fim ≥ início das férias → **409** `vinculo tem afastamento em andamento`;
- **(b)** criar/redatar/aprovar **atestado ou licença** sobrepondo afastamento **aberto** → **409** `periodo ja coberto por afastamento` (o conserto é prorrogar no DP, mensagem aponta);
- **(c)** atestado/licença sobrepondo férias em gozo → **201 com alerta** (`alerta: 'atestado durante ferias: regra matizada, conferir com contador'`) + pendência `AUSENCIA_EM_FERIAS` — decisão do builder registrada: a regra do INSS não permite interditar o registro.
- O `ausencias.service`/`pedidos-ausencia.service` consultam `tx.afastamento` direto (sem importar serviço do DP; sem linhas ou DP desligado → inerte). Testes no ponto real: os três verbos com DP ligado (409/409/201+alerta+pendência), o sentido DP→férias, e com DP desligado (comportamento antigo intacto).

### 5.9 Relatório de saúde

`GET /dp/saude/ativos-sem-aso`: vínculo ativo sem ASO válido na data (considera postergação e retorno pendente) — lista com `motivo` (`SEM_ASO|ASO_VENCIDO|RETORNO_PENDENTE`). É **consulta**, sem tabela própria, sem pendência (anti-spam).

## 6. Bancos, migrações e guardas

- Migrations (`> 20261216105000`, uma por tabela-conceito): `tabela_periodicidade` (global+seed), `aso` (com `arquivoId`→`Arquivo` e `corrigindoId`→`Aso`), `periodicidade_override`, `cat`, `pgr`, `pendencia_dp_saude` (CHECK origem + 4 valores). Padrão da casa de grants: `Aso` imutável depois de criada — SELECT+INSERT, UPDATE só `arquivoId` (registro do que a clínica fez; erro de digitação se conserta por append com `corrigindoId`, 5.2); `Cat`: SELECT+INSERT, UPDATE só `enviadoEm`; override/PGR: escrita sem DELETE; DELETE nunca para nada do DP.
- `RECURSOS` da auditoria ganha `Aso`, `Cat`, `PgrResumo`, `PeriodicidadeOverride` (spec do serviço é lista fechada — atualizar o spec que asserta a lista).
- Guardas: `dp-sem-dinheiro` — lista de tabelas cresce (tripwire), colunas numéricas permitidas somam `mesesvalidade`; `PERMITIDAS` permanece o resto. `dp-rls` cobre as tabelas novas (RLS, grants colunares, seed imutável da periodicidade). DTOs novos no varredor sem-campo-clínico. `dp-sem-folha` estende o fluxo com ASO+CAT+pendências (prova que o C anda sem FOLHA).
- e2e: fluxo da spec-mãe §7 cortado na fase 2 — admissão→ASO admissional→periódico→afastamento→prorrogação→**encerramento**→retorno com ASO agendado→CAT ligada→pendências no 18→relatório; isolamento; flag desligada.

## 7. Deixado ao builder

- Formato de transporte do anexo: adotar exatamente o que os documentos de admissão usam hoje (investigar no plano; nenhuma lib nova).
- Seed exato do NR-7: duas linhas da spec-mãe (2 anos padrão / 1 ano exposição classificada); refinamentos da NR-7 (escolaridade etc.) entram por override, não por linha nova.
- `ASO_VENCENDO`: **uma** pendência por vencimento (não três por janela); a janela 30/15/7 é filtro de relatório.
- Enum de risco do PGR como texto (`GRAU_1..4`) para não esbarrar na guarda de coluna numérica.
- Nome do tipo `TRAJE` da CAT pode virar `TRAJETO` no plano — o que não muda é ser CHECK fechado.

## 8. Fora desta fase (registrado)

Calendário de feriados reais (com E), templates de checklist de férias/afastamento/desligamento (com E/G e H), assinatura digital (fase 5), eSocial/S-2240 (fase C da folha), geração de documentos (fase 5), papel contador externo (decisão aberta do dono).
