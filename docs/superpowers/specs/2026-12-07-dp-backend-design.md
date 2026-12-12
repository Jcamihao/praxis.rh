# Módulo Departamento Pessoal (`DP`) — design do backend

- Data: 2026-12-07
- Status: **APROVADA pelo dono em 2026-12-10** ("sim" para iniciar a fase 1 assumindo as propostas da spec). Plan de execução: `docs/superpowers/plans/2026-12-10-dp-fase-1.md`.
- Recorte: **só backend**; telas depois. Caminho escolhido pelo dono (2026-12-07): módulo no monolito com flag própria, domínio isolado onde há regra.
- Blocos: seleção do dono em 2026-12-07 — **C, H, E, G, D, B**. Os rejeitados por ora (cockpit A, cobrança de insumo F) ficam registrados no fim, sem escopo.

## 1. Intento e porquê

A empresa assina `DP` para nunca mais descobrir atraso depois que ele virou multa: exames que vencem, afastamento com prazo que corre sozinho, desligamento que não perde etapa, mês que fecha com tudo conferido. É o módulo da **rotina que não pode depender de memória** — a literatura (recon de 2026-12-07) é unânime: a dor do DP não é calcular (isso é a `FOLHA`), é "cadê o dado, quem lembra do prazo, o que ficou para trás", com multas por empregado (ASO: R$ 1.436–4.025; CAT: R$ 1.621–8.475; afastamento omitido: R$ 1.812+).

`DP` é vendível **sem** `FOLHA`. Onde os dois se tocam, o `DP` é dono do fato (afastamento, desligamento, checklist) e a `FOLHA` consome; com os dois assinados, cada bloco ganha a parte de dinheiro (simulação no desligamento, cindimento no afastamento).

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- Motor de prazos por regra como dado: periodicidade NR-7, prazos de afastamento por espécie (tabela 18), prazos de obrigação — nada de IF de prazo no código.
- Ficha de saúde por pessoa com ASOs, validades, pendências e as postergações corretas (vencimento em férias/afastamento).
- Fluxos de movimento (admissão, férias, afastamento, desligamento) como checklists gerados dos eventos que já existem, com responsável e prazo.
- Calendário mensal de obrigações por empresa com estado *a fazer / conferido / transmitido* ("feito sem conferência não conta").
- Conferência do mês antes do fechamento, com contagem de pendências e histórico de indicadores.
- Desligamento assistido: prazos legais, checklist, documentos e dossiê do histórico completo desde a admissão.
- LGPD de dados de saúde desde o primeiro campo: **nenhum dado de diagnóstico (CID) entra no sistema, nunca**.

**Não-objetivos (v1)**
- Emitir ASO/laudo/PGR (quem faz é a clínica ocupacional da empresa; o DP registra e lembra).
- Transmitir eSocial (fase C da folha; o DP deixa os dados do evento prontos e conferidos).
- Assinatura digital de documentos, geração de contratos/declarações (fase 5, decisão aberta).
- Saúde do trabalhador "de verdade" (agendas consulta, integras clínica): depois, por integração.
- Movimento de dinheiro (herda a fronteira da folha).

**Anti-objetivos**
- Checklist que vira burocracia morta: passo sem dono e sem prazo não entra.
- Pendência para tudo: o gerador precisa de dedupe e uma fila por pessoa (espinha do conector 18), não spam.

## 3. Domínio (lista do que o módulo tem)

### C — Saúde ocupacional
- `Aso` por vínculo: tipo (ADMISSIONAL, PERIODICO, RETORNO, MUDANCA_RISCO, DEMISSINAL), data de realização, validade calculada pela tabela, arquivo (usa o armazenamento de documentos do projeto), emissor (clínica), resultado sem conteúdo clínico (apto/inapto + data; **sem CID, sem laudo no banco**).
- `TabelaPeriodicidade` como dado: padrão NR-7 (periódico 2 anos; 1 ano com exposição classificada), por empresa com override assinado pelo responsável (fase 2), vigência.
- Regras: admissional antes do primeiro dia (admissão COMPLETA sem ASO = pendência bloqueante do "início liberado", não bloqueio do cadastro); afastamento ≥ 30 dias → agenda ASO de RETORNO para o primeiro dia de volta (gatilho vem de D); vencimento durante férias/afastamento → posterga para o retorno **com a causa registrada** (nunca some a pendência, ela espera); PGR resumido por empresa/função (nível de risco, agentes — dados que o S-2240 um dia vai precisar).
- `CAT` (comunicação de acidente): registro data/hora, natureza, trajeto/tipo; prazo de envio no 1º dia útil (→ pendência E); coerência automática com afastamento de D.
- Relatórios: ativos sem ASO válido; ASOs por vencer (janelas 30/15/7 → pendências).

### D — Motor de afastamentos
- `Afastamento` por vínculo: espécie mapeada na tabela 18 do eSocial, início, fim/prorrogações, relação com trabalho (CAT), documento de origem (atestado de Ausências via conector 6 — que passa a *nascer* daqui com o objeto próprio).
- `TabelaPrazoAfastamento` como dado com os casos do MOS: >15 dias = 16º dia da ocorrência; demais = dia 15 do mês seguinte; somatório de 60 dias; retorno com nova doença no prazo = 1º dia; fim de afastamento = dia 15 do mês seguinte ao retorno. Cada afastamento mostra "prazo correndo agora: X, vence em Y".
- Invariantes: sem concomitantes (exige terminar um para iniciar outro — regra do próprio eSocial); gatilho do ASO de retorno (C); gatilho do cindimento de 15 dias para a `FOLHA`; prorrogação herda espécies.

### B — Checklists por evento
- `ChecklistTemplate`: passos com prazo relativo ao evento (T+2, T+30…), responsável por papel, e "dispara em" (evento de domínio). Templates da v1: admissão (ASO admissional, contrato assinado, cadastro CBO/sindicato, benefícios, comunicação ao gestor), férias (aviso 30 dias, pagamento até 2 dias antes, comunicação ponto), afastamento (documentos, prazos D, retorno), desligamento (usa o H).
- `Checklist` instanciado do evento com data-alvo por passo, dono, histórico; passo vencido → pendência (18). Template do sistema com parâmetros por empresa (offsets, liga/desliga passo) na v1; edição livre de template = fase 5.
- Nada de workflow genérico: o motor conhece 4 gatilhos concretos.

### E — Calendário de obrigações
- `Obrigacao` como dado (código, nome, resolvedor de prazo: fixo/mês/por-empresa): FGTS dia 20, fechamento/DCTFWeb dia 15, CAT (relativa), 13º em novembro/dezembro, periodicidades anuais.
- `ObrigacaoEmpresaMes` por empresa: gerada pelo resolvedor, com estado A_FAZER/CONFERIDO/TRANSMITIDO, responsável e substituto; painel mensal `GET /dp/calendario/:empresa/:mes`; transição de estado com auditoria.
- Calendário *de pessoas* junto: férias precisando de aviso (30 dias) e de pagamento (2 dias antes), ASO (via C), revise do mês ("revisão de segunda-feira" vira uma consulta).

### G — Conferência antes do fechamento
- `GET /dp/conferencia/:empresa/:competencia`: scorecard de checagens-tipadas (sem ASO válido; documento pessoal vencendo; afastado sem fim; desligamento com prazo vencendo; vínculo sem mestre/sem convenção quando FOLHA; pendências de checklist abertas; ponto do período não consolidado quando PONTO), cada uma com severidade AVISO/BLOQUEIO e o caminho do conserto (id do objeto).
- Painel roda sem FOLHA (conferência de fechamento de mês administrativo); com FOLHA, alimenta o `consolidar`/`calcular`.
- `IndicadorMes`: fechadas no prazo, reprocessadas, eventos fora do prazo, pendências abertas ao fechar — série histórica por empresa.

### H — Desligamento assistido
- `DesligamentoProcesso` ancorado no fato que já existe em Pessoas (`dataDesligamento` + aviso prévio do conector 8a): prazos legais contados (pagamento até 10º dia; aviso do aviso), checklist (B), documentos (registro do que existe; geração própria é fase 5), orientações de FGTS/seguro-desemprego como conteúdo fixo.
- Com `FOLHA`: simulação da rescisão anexada; sem: processo anda igual, valores ficam por conta do registro manual do escritório/contador.
- **Dossiê do colaborador**: exportável, histórico completo desde a admissão (documentos conferidos, ASOs, afastamentos, checklists, ponto do período, ausências) — o antídoto do "histórico incompleto vira reclamação trabalhista".

## 4. Fronteiras

- `PESSOAS` é dona do vínculo/desligamento-fato; `DP` é dono do processo e dos registros (ASO, afastamento, checklist, obrigação). Nunca duplica: referencia id.
- `FERIAS` dá datas de gozo (E avisa aviso/pagamento; C faz postergação). `AUSENCIAS` dá o atestado que vira afastamento (D). `PONTO` só entra na G (consolidado do período). `FOLHA` consome D/H; não possui nada do DP.
- Flag: `DP` com dependência `PESSOAS`, fora de `MODULOS_NA_CRIACAO`; desligado = 403/campos nulos no padrão dos contratos.
- Conector 18 (`PendenciaRegra`) é o único caminho para pendência/lembrete; o DP é a maior fonte nova dele.

## 5. API (esboço — contrato nasce no plano)

- `/dp/asos` (+ `/vencendo`, `/pendentes`), `/dp/cats`, `/dp/pgr/:empresa`
- `/dp/afastamentos` (+ `/:id/prorrogacoes`, `/:id/prazo`)
- `/dp/checklists?evento=`, `PATCH /dp/checklists/:id/passos/:passo`
- `/dp/calendario/:empresa/:mes` (+ transições de estado)
- `/dp/conferencia/:empresa/:competencia`
- `/dp/desligamentos/:id` (+ `/dossie` — exportação)
- `/dp/indicadores/:empresa`
- Padrão do projeto: 400/422/404 genérico, texto fixo sem eco, `escritorioId` em toda consulta, guardas de papel por rota, auditoria (LEU em dado de saúde com papel explícito).

## 6. Segurança e LGPD

- ASO/CAT/PGR = **dado sensível** (saúde): cifrados com AAD canônico, papel restrito (ADMIN/ANALISTA), `LEU` auditado, nunca em log/lista não-intencionada; **CID/diagnóstico fora do escopo por design** (regra testada).
- Dossiê exportável tem a mesma nota do CSV da admissão (arquivo fora do sistema) e auditoria dedicada.
- RLS/grants por coluna no padrão; retenção em aberto com o dono (como o resto do produto).

## 7. Testes

- Golden dos motores de prazo: S-2230 nos 5 casos do MOS, NR-7 com postergação em férias e em afastamento, CAT no 1º dia útil com virada de feriado, pagamento de desligamento no 10º dia — relógio injetado, tabela injetada, sem banco.
- Checklist: disparo em cada gatilho, dedupe de pendência, passo vencido→18.
- e2e: admissão→ASO→periódico→afastamento→prorrogação→retorno (ASO agendado)→desligamento→dossiê; isolamento entre escritórios; DP sem FOLHA (todos os blocos andam); flag desligada.
- Mutantes nos motores como gate (padrão do repo).
- "Sem CID": teste que rejeita campo/texto de conteúdo clínico no DTO.

## 8. Fases

- **0 — Validação** (antes de qualquer linha de código do plano): guia de 40 min com quem opera DP (empresa com DP interno; contador que faz DP de PME), confrontando C, H, E, G, D, B com a rotina real. Cada bloco é **aposta confirmada até aqui apenas pela literatura + escolha do dono**.
- **1 — B + D + checklist de admissão**: o motor de checklist mínimo e o de afastamentos (conector 6 vira objeto); primeiras pendências reais no 18.
- **2 — C (saúde ocupacional)**: maior superfície de multa, depende só do cadastro.
- **3 — E + G**: calendário e conferência, que finalmente têm dados para doer.
- **4 — H**: desligamento assistido + dossiê (consome B, C, E e a folha quando existir).
- **5 — depois/aspira**: geração de documentos (contratos, notificações, declarações) com templates; edição livre de checklists; integração com clínicas ocupacionais; acompanhamento trabalhista (notificações/prazos/provas); transmissão de eventos SST junto da fase C da folha.

## 9. Decisões em aberto com o dono

Decididas em 2026-12-10 (dono, "sim" à proposta da spec): **(1)** a fase 0 (guia com quem opera DP) corre em paralelo — a fase 1 começa sem esperar o contato, e o que a fase 0 ensinar vira ajuste de template/tabela, não revisão de motor; **(2)** "início liberado" da admissão é alerta forte + pendência, sem bloqueio de cadastro; **(5)** confirmado — flag ligada pelo comando. Seguem em aberto, sem bloquear a fase 1: **(3)** geração de documentos (continua fase 5 até o dono mover); **(4)** papel "contador externo" (o sistema só tem ADMIN/ANALISTA; decisão adiada).

1. Contato real para a fase 0 (alguém que opere DP — empresa ou contador).
2. "Início liberado" da admissão bloqueia sem ASO admissional, ou só alerta? (proposta: alerta forte + pendência, sem bloqueio de cadastro).
3. Geração de documentos (contrato/declaração) — entra em qual fase da vida do produto?
4. Painel do DP merece leitura por papel de "contador externo" (perfil de acesso futuro)?
5. Preço/embalagem do pacote é comercial; flag ligada pelo comando como hoje.

## 10. Deixado ao builder

Formato de tabela de periodicidade/prazos; granularidade do papel em dado de saúde; lib de cálculo de prazo útil (feriados — reusa o módulo de Ponto/férias?); layout do dossiê exportável.

## Fora do escopo por ora (rejeitados pelo dono em 2026-12-07)

- Cockpit semanal multi-empresa (A) e cobrança de insumo de gestores/links (F) — voltam como candidatos quando houver tração; sem design.
