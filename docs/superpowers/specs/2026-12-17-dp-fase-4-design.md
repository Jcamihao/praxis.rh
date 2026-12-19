# DP fase 4 — Desligamento assistido (bloco H) + dossiê — design backend

Data: 2026-12-17. Dono: produto (escolha do bloco) — implementação só backend; telas em ciclo próprio depois.
Mãe: `2026-12-07-dp-backend-design.md`, seção 3, bloco H. Precedentes de padrão: blocos E e G (fase 3, na develop desde `caf943c`).

## 1. Intento e porquê

O desligamento é o evento do DP com mais multa trabalhista por etapa perdida: verbas em 10 dias (CLT art. 477 §6º), eSocial S-2299 no 7º dia útil do mês seguinte, guias de FGTS, orientações de seguro-desemprego que variam com o motivo. Hoje o produto registra o FATO (PESSOAS: `dataDesligamento` + aviso prévio 8a) e o G cobra o art. 477 no scorecard do mês — mas não existe o PROCESSO: ninguém acompanha o desligamento desde o aviso até a última guia, nem existe o dossiê "histórico completo desde a admissão" que evita reclamação trabalhista por histórico incompleto.

H entrega: `DesligamentoProcesso` por vínculo com desligamento (agendado ou já ocorrido), prazos legais contados, checklist do desligamento no motor B, registro de pagamento e motivo, orientações fixas de FGTS/seguro-desemprego, link para a simulação de rescisão da FOLHA quando existir, e o dossiê exportável em CSV com auditoria dedicada.

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- Painel `dp/desligamentos?empresaId=` lista (e materializa sob demanda) os processos da empresa, incluindo desligamentos AGENDADOS (vínculo ativo com `dataDesligamento` futura, aviso em curso).
- Prazos derivados, nunca gravados como estado: pagamento (`dataDesligamento + 10`, mesma constante `PRAZO_PAGAMENTO_RESCISAO_DIAS` do G — fonte única) e S-2299 (7º dia útil do mês seguinte ao fato, com feriados do escritório).
- Motivo do desligamento é dado do DP (PESSOAS não o possui): enum fechado, gravação manual, dirige as orientações fixas.
- `pagoEm` manual (data civil): com ou sem FOLHA o DP registra o pagamento; sem FOLHA é o único registro, com FOLHA não existe quem o registre.
- Checklist `DESLIGAMENTO` instanciado no motor B existente (mesmo `PATCH /dp/checklists/...` de conclusão; empresa ajusta offsets/desativa passo via `ChecklistParametro` como em ADMISSAO).
- Dossiê CSV por vínculo: documentos, ASOs (tipo e datas apenas — sem espécie/resultado/diagnóstico), afastamentos, ausências, checklists e ponto consolidado do período — com auditoria `EXPOROU` dedicada e o teto de exportação existente.
- Fonte de pendência nova no conector 18: `DESLIGAMENTO_PRAZO` (pagamento sem `pagoEm` com prazo vencendo/vencido), no padrão das outras fontes.

**Não-objetivos (deste ciclo)**
- Geração de documentos (TRCT, guias, notificações) — fase 5 da spec-mãe; H só registra o que existe.
- Telas; simulação de valores (FOLHA é dona, H só referencia); homologação sindical/assistida (conteúdo fixo menciona, não calcula); projeção de aviso prévio além do que a tabela `AvisoPrevio` já guarda.
- Segundo verificador do art. 477: o G continua sendo o verificador do mês; a fonte 18 é o lembrete do dia; o H é o acompanhamento. As três vistas reusam a MESMA regra pura do G.

**Anti-objetivos**
- Dossiê com dado de saúde (espécie de afastamento, resultado/espécie de ASO, CID) — vetado por design; só datas, tipos e títulos.
- Processo criado "de cima" por PESSOAS ao gravar o fato — quebra a fronteira (dependência é DP→PESSOAS; PESSOAS não conhece DP).
- Segundo relógio de prazo: reescrever contagem de 10 dias ou de dia útil em vez de reusar `PRAZO_PAGAMENTO_RESCISAO_DIAS`, `proximoDiaUtil` e `feriadosDoPrazo`.

## 3. Abordagens (decididas com o dono)

- **(a) Processo só pós-fato** (letra da spec-mãe): simples, mas o "assistido" chega depois do dano — DP opera o desligamento a partir do aviso. Recusada.
- **(b) Processo desde o aviso — ESCOLHIDA**: o fato agendado (desligamento futuro com aviso) já existe em PESSOAS; o painel nasce do JOIN de vínculos com `dataDesligamento not null` (passado ou futuro) e materializa o processo sob demanda no GET, como o painel do calendário (E). Cobre aviso do aviso, pagamento antes do vencimento e guias sem acoplar módulos.
- (c) Criação explícita pelo escritório (`POST /dp/desligamentos`): burocracia sem ganho — o fato já é o gatilho natural. Recusada.

## 4. Modelo de dados

`DesligamentoProcesso` (tabela tenant nova, padrão do módulo):

```
PK (escritorioId, vinculoId)                    -- um processo por vínculo (o fato é a âncora)
fk vinculo  (vinculoId, escritorioId) -> Vinculo(id, escritorioId)  RESTRICT / UPDATE CASCADE
fk usuario  (concluidoPorId, escritorioId) -> Usuario(id, escritorioId) RESTRICT (nullable)
dataFato        DATE NOT NULL  -- dataDesligamento vigente quando o processo foi (re)ancorado
motivo          TEXT NULL  CHECK IN enum abaixo
pagoEm          DATE NULL  -- registro manual do pagamento das verbas
estado          TEXT CHECK IN ('ABERTO','CONCLUIDO')  -- default ABERTO
concluidoEm     TIMESTAMPTZ NULL
concluidoPorId  TEXT NULL
criadoEm        TIMESTAMPTZ default now()
atualizadoEm    TIMESTAMPTZ default now() @updatedAt
CHECK carimbos: (estado='ABERTO') = (concluidoEm IS NULL AND concluidoPorId IS NULL)
```

Enum `motivo` (fechado; vira CHECK na migration e const no código, espelhando `MODULOS`):
`SEM_JUSTA_CAUSA`, `JUSTA_CAUSA`, `RESCISAO_INDIRETA`, `PEDIDO_DEMISSAO`, `RESCISAO_ACORDO`, `CONTRATO_ENCERRADO`, `APOSENTADORIA`.

Migration nova: `CREATE TABLE` + CHECKs + FKs + `REVOKE ALL` / `GRANT SELECT, INSERT` / `GRANT UPDATE (dataFato, motivo, pagoEm, estado, concluidoEm, concluidoPorId, atualizadoEm)` ao `praxis_rh_app` (sem DELETE) + RLS `tenant_isolation` (ENABLE/FORCE/policy) no padrão das anteriores.

**Reancoragem (fato mudou depois de materializado).** O `PATCH` de PESSOAS pode remover/remarcar `dataDesligamento`. O sync de qualquer rota compara `dataDesligamento` do vínculo com `dataFato`: diferente (ou processo órfão reaparecendo com fato novo) → `dataFato` atualiza e o processo **reseta** (`estado=ABERTO`, carimbos limpos, `pagoEm=null`, `motivo=null`): desligamento novo é um desligamento novo, e reaproveitar "pago/concluído" seria mentira. Órfão de fato removido fica invisível (a lista nasce dos vínculos) e o histórico permanece auditável. Decisão registrada.

**Checklist do desligamento exige rework da FK de `Checklist`** (hoje `eventoId` tem FK obrigatória para `Admissao` — `eventoId=vinculoId` violaria). A mesma migration desta fase:
- CHECK de `evento` ampliado para `IN ('ADMISSAO','DESLIGAMENTO')`;
- colunas tipadas novas: `admissaoId TEXT NULL` (FK → Admissao) e `vinculoId TEXT NULL` (FK → Vinculo), relações opcionais no Prisma; `eventoId` continua a chave lógica mas **perde a FK** (vira TEXT puro; a unique composta existente permanece);
- data migration: `UPDATE "Checklist" SET "admissaoId"="eventoId" WHERE evento='ADMISSAO'`; CHECK novo casa evento com coluna: `(evento='ADMISSAO') = ("admissaoId" IS NOT NULL AND "vinculoId" IS NULL)` e `(evento='DESLIGAMENTO') = ("vinculoId" IS NOT NULL AND "admissaoId" IS NULL)`;
- instância do desligamento: `evento='DESLIGAMENTO'`, `templateCodigo='DESLIGAMENTO'`, `vinculoId=<vínculo>`, `eventoId = <vinculoId>#<dataDesligamento>` (sintético) — um segundo desligamento do mesmo vínculo no futuro instancia checklist novo em vez de bater na unique, e o checklist antigo fica como história (tabela append-only, sem DELETE de runtime);
- `GET /dp/checklists?evento=` passa a aceitar `DESLIGAMENTO`; o código de ADMISSAO passa a consultar pela coluna `admissaoId` e trata a relação nullable (o join admissao→vínculo→pessoa continua só para ADMISSAO).

`PendenciaRegra_origem_check`: migration amplia com `DESLIGAMENTO_PRAZO` (mesma ampliação em `ORIGENS_PENDENCIA`).

## 5. Regras puras (`src/dp/regras/desligamento.ts`, sem banco/relógio)

- `prazoPagamento(dataDesligamento)` = `somarDias(dataDesligamento, PRAZO_PAGAMENTO_RESCISAO_DIAS)` — importa a constante do G; teste golden ancora as duas vistas no mesmo número.
- `setimoDiaUtilMesSeguinte(dataFato, feriados)` = 7º dia útil (seg-sex, não feriado) do mês CIVIL seguinte ao fato, usando `proximoDiaUtil`/regra de fim de semana de `regras/dia-util.ts` + `feriadosDoPrazo`. Golden com virada de mês/feriado nacional/feriado de escritório.
- `estados`: máquina em código — `ABERTO -> CONCLUIDO` exige `pagoEm` preenchido (409 `pagamento nao registrado` no service); `CONCLUIDO -> ABERTO` (reabrir) só ADMIN (precedente: desfazer TRANSMITIDO no E). Demais transições 409.
- `orientacoesDoMotivo(motivo)` → `{ fgts: string[]; seguroDesemprego: string[]; aviso: string[] }` — conteúdo FIXO versionado no código (linhas por variante; nada clinical, nada de valor monetário): saque integral + multa 40% (SEM_JUSTA_CAUSA, RESCISAO_INDIRETA, APOSENTADORIA, CONTRATO_ENCERRADO com saque-depósito-recisão), saque 20% + multa 20% + aviso 50% (RESCISAO_ACORDO, art. 484-A), sem saque (JUSTA_CAUSA; PEDIDO_DEMISSAO com nota do saque-depósito após 1 ano), seguro-desemprego somente nas variantes legais com a nota "regra do programa vigente". `motivo` null → orientações genéricas + campo `semMotivo: true` na resposta do painel/detalhe (não 422, não origem 18).

Template `TEMPLATE_DESLIGAMENTO` em `regras/checklist.ts` (o tipo `TemplateChecklist.codigo` abre para `'ADMISSAO' | 'DESLIGAMENTO'`), offsets contados do FATO (`dataDesligamento`):

| codigo | titulo | offset | papel |
|---|---|---|---|
| `VERBAS_RESCISORIAS` | Pagamento das verbas rescisorias (ate o 10º dia) | +10 | ANALISTA |
| `FGTS_LIBERACAO` | Guias e liberacao do FGTS (TRCT/chave de conectividade) | +10 | ANALISTA |
| `DOCUMENTOS_COMPROVANTES` | Entrega de comprovantes e formulários ao trabalhador | +10 | ANALISTA |
| `ESOCIAL_S2299` | Evento S-2299 no eSocial (ate o 7º dia util do mes seguinte) | +10 base | ANALISTA |

O alvo do `ESOCIAL_S2299` é calculado (não offset fixo): a instanciação monta um `ParametroEmpresa` sintético cujo `offsetsDias[ESOCIAL_S2299]` = `setimoDiaUtilMesSeguinte(...) - dataFato`, respeitando override explícito da empresa (ordem: parâmetro da empresa > regra de dia útil > template). Isso fica documentado no service; o motor B não muda.

## 6. Service, sync e API (`DesligamentosService` no módulo DP)

Gate: `@RequerModulo('DP')` + `@Papeis('ADMIN','ANALISTA')`; escrita de reabertura checa ADMIN no service. Empresa validada `findFirst({ id, escritorioId })` → 404; vínculo validado na empresa/escritório → 404.

**Materialização compartilhada** (precedente E: a busca de linha chama `materializaMes`): TODAS as rotas abaixo — painel, detalhe, os três PUTs e o dossiê — passam pelo mesmo helper `garantirProcesso(tx, vinculo)` para vínculo com `dataDesligamento not null` (cria processo + instancia checklist se faltam, reancora se o fato mudou; INSERTs sem auditoria). Vínculo sem desligamento não materializa nunca → 404 em qualquer rota do H.

- `GET dp/desligamentos?empresaId=` — painel: vínculos da empresa com `dataDesligamento not null` (ordenados por `dataDesligamento desc`, `take 200` + `truncado`), materializa processo ausente (INSERT sem auditoria, como o painel E) e instancia o checklist do desligamento (sem auditoria). Linha: `vinculoId, pessoaId, dataDesligamento, estado, motivo, pagoEm, prazoPagamento, vencido (pagoEm null e hoje > prazo), aviso (resumo de AvisoPrevio: tipo/inicio/fim, ou null), checklistId`. Auditoria `LEU, DesligamentoProcesso` quando lista não vazia.
- `GET dp/desligamentos/:vinculoId` — detalhe: processo + `prazoPagamento` + `prazoS2299` + estado do aviso + resumo do checklist (via checagem de passos vencidos já existente) + documentos do vínculo (id/tipo/status/validade) + `orientacoes` fixas do motivo + `rescisao` `{ id, tipo, criadoEm }` da FOLHA mais recente do vínculo quando módulo FOLHA ativo, senão null (echo mínimo; valores ficam na tela da FOLHA). `LEU` quando com conteúdo.
- `PUT dp/desligamentos/:vinculoId/motivo` `{ motivo: enum | null }` — 400 fora do enum; grava + auditoria `ALTEROU`.
- `PUT dp/desligamentos/:vinculoId/pagamento` `{ pagoEm: AAAA-MM-DD | null }` — data antes do fato → 400; limpar (`null`) num processo `CONCLUIDO` → 409 (`desligamento concluido: reabra para limpar pagamento`, mantém a invariante "concluir exige pagoEm"); grava + auditoria `ALTEROU`.
- `PUT dp/desligamentos/:vinculoId/estado` `{ estado }` — `CONCLUIDO` sem `pagoEm` → 409; carimba data/usuário; reabrir só ADMIN (não-ADMIN → 403 com texto fixo); idempotente (mesmo estado = 200 sem auditoria nova, padrão E); auditoria `ALTEROU` + trilha no recurso `DesligamentoProcesso` com alvo `DesligamentoProcesso:<vinculoId>`.
- `GET dp/desligamentos/:vinculoId/dossie` — CSV (abaixo), papel ADMIN ou ANALISTA.

Recurso novo `DesligamentoProcesso` em `RECURSOS` (+ spec da auditoria); limpeza `desligamentoProcesso.deleteMany` antes de vínculo/usuario no `acesso-owner.ts`.

## 7. Dossiê (`regras/dossie.ts` puro + service)

CSV com uma linha por registro, colunas fixas `secao,data,titulo,detalhe` (padrão `escreverCsv`; sem colunas por seção para não haver CSV "ragged"):

- `FATO` — admissão, cargo, empresa, desligamento, motivo, aviso prévio (tipo e datas).
- `DOCUMENTOS` — um por `DocumentoEnviado` do vínculo: tipo, status, validade (sem nome de arquivo).
- `ASOS` — uma linha por registro de ASO do vínculo (histórico, incluindo os corrigidos, marcados no `detalhe`): só `tipo` e `realizadaEm`. **Sem vencimento derivado** (o vencimento é função do estado de saúde atual e da espécie decifrada — não pertence a um arquivo de histórico), sem espécie/resultado: dado de saúde fica fora do arquivo que sai do sistema; o vínculo com o ASO fica no produto.
- `AFASTAMENTOS` — datas início/fim e status do prazo (sem espécie).
- `AUSENCIAS` — datas e título (sem texto clínico de atestado).
- `CHECKLISTS` — template, passo, alvo, feito ou não.
- `PONTO` — por competência consolidada do vínculo: `id` da consolidação + `corrigidoEm` (referência; dado financeiro é da FOLHA e não sai daqui). Nada de valores.

**Teto**: o `limite-exportacao` do repo é rate limit, não teto de linhas — o dossiê define os dois: consome o rate limit com chave nova em `RecursoExportacao` (`DOSSIE_DESLIGAMENTO`; a rota pode responder 429 como as outras exportações) **e** tem teto próprio de 500 linhas por seção (constante `DOSSIE_LINHAS_POR_SECAO`); seção que estourar emite linha `TRUNCADO,<secao>,...` no lugar do resto dela (o resto do arquivo segue). Auditoria dedicada: `EXPOROU, DesligamentoProcesso, <vinculoId>` + `LEU, Aso` (o dossiê lê ASOs). Arquivo sai sem carimbo de watermark — mesma nota do CSV da admissão (arquivo fora do sistema, a responsabilidade passa a ser do escritório).

## 8. Fonte de pendência 18 (`fonte-desligamento-prazo.ts`)

No padrão das fontes (**fonte nunca materializa/sincroniza em leitura**, precedente `FonteChecklistVencido`): a coleta deriva dos VÍNCULOS da empresa com `dataDesligamento not null` (`>= hoje - JANELA_DESLIGAMENTOS_DIAS` para não ressuscitar fato morto — a constante é a do G, hoje local ao `conferencia.service.ts`; esta fase a promove para `regras/conferencia.ts` ao lado de `PRAZO_PAGAMENTO_RESCISAO_DIAS`, fonte única; `<= hoje + 45` para cobrir a janela do 7+10), LEFT JOIN com o processo quando existir — processo ausente conta como ABERTO sem pagamento (desligamento nunca aberto no painel NÃO perde o lembrete, que é justamente o caso de quem esquece), `pagoEm`/`CONCLUIDO` do processo desligam o candidato, e vínculo reaberto (`dataDesligamento` null) não gera candidato nenhum (sem pendência eterna para órfão). Candidato quando `pagoEm null` e `prazoPagamento <= hoje + ALERTA_RESCISAO_DIAS` (7 dias — mesmo limiar do AVISO do G), `venceEm = prazoPagamento`, chave `DESLIG:{vinculoId}:{prazoPagamento}` (pagar = some da coleta; vencido velho vira RESOLVIDA na reconciliação, padrão do motor), `empresaClienteId` do vínculo, título via `tituloDaPendencia` ("Pagamento da rescisao de <nome> vence em/venceu <data>"). Roda só com DP ligado. Registrada na lista de fontes do motor.

Campo `semMotivo` no painel/detalhe quando `motivo null` (orientações genéricas); **não** é origem no motor 18 — só uma linha informativa da resposta, nada de fonte/escrita extra.

## 9. Testes

- **Golden puro** (`desligamento.spec.ts`, `dossie.spec.ts`, spec do template): prazo de pagamento nas bordas (10/11, véspera de feriado — o prazo é dia corrido por lei; o golden ANOTA que não pula feriado), 7º dia útil com virada de mês, feriado nacional e de escritório, máquina de estados completa (inclui CONCLUIR sem pagoEm = 409 e reabrir não-ADMIN), `orientacoesDoMotivo` para os 7 motivos + null, template imutável (5 invariantes do padrão B: passo sem dono/prazo não nasce).
- **e2e `dp-desligamentos.e2e-spec.ts`**: materialização no painel (inclusive agendado — aviso em curso), idempotência do sync, motivo/pagamento (400/409/404), concluir/reabrir (403 não-ADMIN; idempotência; trilha de auditoria), detalhe com/sem FOLHA (rescisão referenciada só com módulo), dossiê (colunas fixas, sem string da espécie de afastamento/ASO no corpo — teste negativo LGPD, `EXPOROU` na trilha), fonte 18 (processo pendente vira candidato com a chave certa; pago = sai), gates 403 sem DP, truncado.
- Regressões DP/G/auditoria/pendências no padrão dos ciclos anteriores; mutantes nos motores novos como gate do repo.

## 10. Decisões do builder (propostas — o dono pode derrubar)

1. `motivo` e `pagoEm` moram no processo (não em PESSOAS/RescisaoCalculo): DP é dono do processo; pagamento sem FOLHA não tem outro lugar.
2. CONCLUIR exige `pagoEm` (honestidade mínima do "assistido"); reabrir é ADMIN (precedente E).
3. Processo órfão (vínculo reaberto) fica no banco, some do painel; sem DELETE de runtime.
4. `eventoId` do checklist de desligamento = `<vinculoId>#<dataFato>` (chave lógica sintética; a âncora real é a coluna nova `vinculoId`, que mantém a FK) — segundo desligamento no mesmo vínculo instancia checklist novo e preserva o antigo como história.
5. Dossiê é CSV de referência (ids/tipos/datas), nunca conteúdo: documento, ASO cifrado e dinheiro ficam no produto.
6. Fonte 18 usa o limiar de 7 dias do G (constante do G, não número novo) e só o prazo de pagamento (S-2299 fica no checklist, que já vira pendência pelo `CHECKLIST_PASSO_VENCIDO`); a coleta nasce do VÍNCULO (fonte não materializa), processo ausente = sem pagamento.
7. Detalhe da rescisão ecoa só `id/tipo/criadoEm` (valores são da tela da FOLHA).
8. Painel limitado a 200 vínculos da empresa por página, com `truncado` (padrão dos tetos do repo).
9. Mudança do fato reancora e reseta o processo (`dataFato` registra a âncora): desligamento novo não nasce "pago/concluído".
10. Limpar `pagoEm` em processo `CONCLUIDO` é 409 (reabrir primeiro) — única forma de manter a invariante sem amarrar o CHECK do banco a duas tabelas de sentido.
11. Dossiê tem teto próprio de 500 linhas/seção com linha `TRUNCADO` **e** consome o rate limit com chave `DOSSIE_DESLIGAMENTO` (o `limite-exportacao` do repo não é teto de linhas; assumir o contrário seria teto falso).
12. ASO do dossiê = histórico de registros (inclusive corrigidos, com flag) só com tipo/data — sem vencimento derivado (a derivação usa espécie decifrada e o estado de saúde atual, que não podem sair do sistema).

## 11. Deixado ao plano

Ordem das tasks, migrações exatas (nomes/data), fixtures do e2e, wiring do fonte no módulo de pendências, e texto final das orientações fixas (conteúdo redacional das constantes, revisível sem schema).
