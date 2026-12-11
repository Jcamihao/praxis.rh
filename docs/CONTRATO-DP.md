# Contrato de Departamento Pessoal (backend) — fase 1

Design aprovado pelo dono em 2026-12-10 (`docs/superpowers/specs/2026-12-07-dp-backend-design.md`), executado pelo plano da fase 1 (`docs/superpowers/plans/2026-12-10-dp-fase-1.md`). **Só backend**: telas são projeto próprio do dono depois. O DP registra, calcula prazos e apita vencimentos — **o DP não movimenta dinheiro e não calcula folha**: quem precisa do dinheiro (INSS, FGTS, salário durante a ausência) resolve no sistema do contador/empresa. A fase 1 entrega o flag, o objeto `Afastamento` com prazo corrente derivado, o checklist de admissão e as pendências que apitam sozinhas no motor 18.

## DP-1. Módulo

Chave `DP` em `MODULOS` (CHECK ampliado por migration), assinável, **não ligada** por `criar-escritorio` nem por `PATCH /usuarios` — liga-se pelo mesmo caminho administrativo da folha, a critério do dono. Exige `PESSOAS` ligado (409 ao ligar sem ele; 409 ao desligar `PESSOAS` com `DP` ligado), no desenho de `FERIAS`/`PONTO`/`FOLHA`. Toda rota DP com `@RequerModulo('DP')` e `Cache-Control: no-store` (dado clínico). **Depende de PESSOAS e de nada mais**: o DP funciona com `FOLHA` e `FERIAS` desligados — provado em `test/dp-sem-folha.e2e-spec.ts`.

## DP-2. Afastamento: objeto com conteúdo clínico cifrado

Rotas (todas sob `@RequerModulo('DP')`):

| Rota | Corpo/consulta | O que faz |
| --- | --- | --- |
| `GET /dp/health` | — | existência do módulo (`{ modulo: 'DP' }`) |
| `POST /dp/afastamentos` | `{vinculoId, especie, inicio, fim?, observacao?, ausenciaOrigemId?}` | cria o afastamento (201) |
| `GET /dp/afastamentos` | `?vinculoId=&estado=aberto\|fechado` | lista com prazo corrente calculado |
| `GET /dp/afastamentos/:id/prazo` | — | o prazo vigente de um afastamento |
| `POST /dp/afastamentos/:id/prorrogacoes` | `{inicio, fim}` | prorrogação append-only de afastamento **fechado** |
| `GET /dp/checklists` | `?evento=ADMISSAO` | lista e **instancia sob demanda** |
| `PATCH /dp/checklists/:id/passos/:codigo` | `{feito}` | conclui/reabre passo (auditado) |

`especie` é catálogo fechado (`AUXILIO_DOENCA`, `ACIDENTE_TRABALHO`, `MATERNIDADE`, `OUTRA`) e **nunca fica legível no banco**: `especieCifrada`/`observacaoCifrada` com AES-256-GCM e AAD `tabela|coluna|id|escritorioId` (`src/dp/campos-afastamento.ts`), no desenho de `Ausencias.conteudo`. Datas de entrada são texto `AAAA-MM-DD` (nada de `Date` cru no DTO). `observacao` (≤500) passa pela guarda de conteúdo clínico (DP-7): CID/diagnóstico/laudo/nexo causal são 422; "atestado"/"médico" **não** barram — vocabulário operacional do domínio. A leitura de campos cifrados **audita `LEU`** (recursos `Afastamento`/`AfastamentoProrrogacao`/`Checklist`/`ChecklistPasso` na lista fechada de `RECURSOS`); criação/alteração auditam `CRIOU`/`ALTEROU`. Concorrência: `pg_advisory_xact_lock` por `vinculoId` serializa escrita do vínculo; criar afastamento com um aberto no vínculo devolve **409 `afastamento em andamento`**; prorrogar afastamento aberto devolve **409 `afastamento aberto: feche para prorrogar`** — na fase 1 o fim se define na criação (fase 2 traz o encerramento por rota).

## DP-3. Tabela de prazos é global e só de migração

`TabelaPrazoAfastamento` **sem `escritorioId`** (decisão do dono): regra nacional do art. 60 da Lei 8.213/1991. Seed de 5 linhas **nesta migration** (`CONCESSAO_MAIOR_15`, `CONCESSAO_ATE_15`, `SOMATORIO_60`, `NOVA_DOENCA_NO_PRAZO`, `FIM_AFASTAMENTO`), `calc` ∈ {`DIA_16_DA_OCORRENCIA`, `DIA_15_MES_SEGUINTE`, `PRIMEIRO_DIA_DO_EVENTO`}, `janelaDias` nulo ou >0 por CHECK. GRANT da app é **apenas SELECT** (nenhuma rota escreve; provado em `test/dp-rls.e2e-spec.ts` — UPDATE/INSERT/DELETE negados, seed intacto). CRUD com vigência e override por empresa ficam na fase 3. O motor recebe a linha como dado (`LinhaPrazo`) — a tabela do banco é espelho, não autoridade.

## DP-4. Prazo corrente é derivado, prorrogação é append-only

Motor **puro** em `src/dp/regras/prazos.ts` (sem Prisma): `prazoCorrente(estado, tabela)` escolhe a regra aplicável entre o histórico de afastamentos/prorrogações do vínculo e devolve `{codigo, descricao, venceEm, vencido}`. **Prazo corrente nunca é coluna** — deriva-se do histórico (prazo antigo é reconstruível, não congelado), e "nova doença no prazo" (60 dias, art. 60 §3º) não é campo: deriva-se do evento na janela. `AfastamentoProrrogacao` é append-only (CHECK `fim >= inicio`, sem UPDATE nem DELETE concedidos); o `fim` do afastamento prorrogado é **rederivado** no mesmo transaction — por isso o UPDATE da app nessa tabela é apenas em `fim`/`atualizadoEm`. **Bloqueios entre módulos (férias/atestado) são só alerta na fase 1**, e o afastamento **não bloqueia cadastro nenhum**: trabalhar de atestado gera alerta forte e pendência, não interdição (decisão do dono).

## DP-5. Checklist de admissão: template puro, estado persistido

Template fechado em `src/dp/regras/checklist.ts` (motor puro, 5 passos contados da **completamento da admissão** — `completaEm`): `ASO_ADMISSIONAL` T+0 (ANALISTA), `CONTRATO_ASSINADO` T+2 (ADMIN), `CADASTRO_CBO_SINDICATO` T+3 (ANALISTA), `BENEFICIOS` T+5 (ANALISTA), `COMUNICACAO_GESTOR` T+0 (ADMIN). A data-alvo **grava no banco** na instância (`Checklist`/`ChecklistPasso`, RLS por `escritorioId`) — histórico auditável; `vencido` é **derivado de `alvoEm` vs hoje** na leitura, nunca coluna. O template por empresa vira `ChecklistParametro` (`desativados[]`/`offsetsDias`), **somente leitura para a app** — escrita é do dono até a fase 3 (API de parâmetro é fase 3). A materialização é **sync-on-demand** (não há sistema de eventos no repo): o `GET /dp/checklists` sincroniza admissões `COMPLETA`/`EXPORTADA` sem checklist na hora, sem escrever em listagem alheia; a fonte de pendência **não** sincroniza (leitura pura). Conclusão é pareada: `feitoEm`/`feitoPorId` vivem e morrem juntos (CHECK no banco); reabrir passo não-concluído devolve **409 `passo nao esta concluido`**. Desligar o módulo DP não apaga checklist nem histórico.

## DP-6. Pendências: três fontes novas, motor 18 intacto

As fontes entram como membros novos de `FontePendencia`/`PENDENCIA_FONTES` (migrations ampliaram o CHECK `origem` da tabela do motor — o motor **não muda**):

| Origem | Chave | Dispara quando |
| --- | --- | --- |
| `ATESTADO_SOMA` | `ATSOMA:<vinculoId>:<inicioJanela>` | atestados do vínculo somam >15 dias na janela de 60 |
| `AFASTAMENTO_PRAZO` | `AFPR:<afastamentoId>:<codigoPrazo>` | prazo corrente do afastamento vence em ≤15 dias ou venceu |
| `CHECKLIST_PASSO_VENCIDO` | `CHECKLISTPASSO:<passoId>` | passo instanciado sem conclusão com data-alvo em dia anterior |

Dedupe pela chave `(escritorioId, origem, chave)` do motor 18 — a mesma pendência não nasce duas vezes; sumiu o candidato, a `SUGERIDA` vira `RESOLVIDA`; reapareceu, reabre a mesma linha. A sincronização nunca toca `ACEITA`/`DISPENSADA`/`RESOLVIDA` para lá do desenho do 18 (resolver só alcança `SUGERIDA`). As três fontes só produzem com `DP` ligado.

## DP-7. Nenhum caminho do DP leva a dinheiro nem guarda clínica

Guarda `test/dp-sem-dinheiro.e2e-spec.ts`: nenhuma rota cita pagamento/verba/salário/valor/INSS/FGTS; não existe `DELETE` nem rota de ligar/desligar em `src/dp`; nenhum DTO tem campo `cid*`/`diagnostico*`/`laudo*`; as tabelas do DP são exatamente as 6 conhecidas (tripwire); e **nenhuma coluna numérica existe** exceto contagem de dias (`dias`, `diasPrazo`, `version`). A guarda clínica (`src/dp/regras/conteudo-clinico.ts`) barra CID/diagnóstico/laudo/nexo causal no texto livre, com falsos positivos registrados no teste unitário. A prova "folha não muda": nenhum arquivo de `src/folha` foi tocado na fase 1, e as suítes `test/folha-*.e2e-spec.ts` passam inalteradas — a única linha compartilhada é o catálogo `MODULOS` (que ganhou `DP`; assinável não é pagável).

## O que ficou para as próximas fases (do plano)

Rota de encerramento de afastamento (`PATCH .../fim`) e upload real de anexo (fase 2), bloqueio duro férias↔atestado (fase 2), calendário `DpCalendarDay` com motor único (fase 2, bloco D), painel de relatórios de prazo (fase 3), CRUD auditado da tabela de prazos com vigência + API de `ChecklistParametro` (fase 3), integrações de contato externo (fase 3, bloco B). O bloco A da folha (10-B/10-C com contador) continua em outra sessão e não toca nada do DP.
