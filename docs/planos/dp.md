# DP (saúde ocupacional, afastamentos, checklists)

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Detalhe: `docs/superpowers/specs/2026-12-07-dp-backend-design.md`, `2026-12-11-dp-fase-2-design.md`.

**Pronto (produção):** fase 1 (checklists por evento, motor de afastamentos); fase 2 (ASO, CAT, PGR com assinatura eletrônica simples, só ADMIN assina; periodicidade; feriados na CAT; DP-12); front do DP (painel, afastamentos, ASO, CAT, PGR, checklists, periodicidade, lembretes).

**Pronto na develop:** fase 3 backend (calendário de obrigações `ObrigacaoCalendario`, máquina A_FAZER→CONFERIDO→TRANSMITIDO; conferência antes do fechamento com scorecard e `IndicadorMes`); pendências do DP com destino no front.

**Fase 4 (backend) integrada na develop em 2026-12-19** (merge `--no-ff` local, sem push, fora de produção): desligamento assistido (`DesligamentoProcesso`, migration `20261227110000_desligamento_processo`, `dp/desligamentos`), fonte de pendência `DESLIGAMENTO_PRAZO`, dossiê CSV (`GET dp/desligamentos/:vinculoId/dossie`, 30/h por usuário, teto de 501 linhas por seção, auditoria `EXPOROU`) e correção de `sincronizarAdmissao` (500 em leituras simultâneas). **Decisões do dono (2026-12-19, "sigo as recomendações"):** exceção estreita do guard `dp-sem-dinheiro` para as palavras pagamento/pago só na data `pagoEm` do desligamento; dossiê mantém o tipo do ASO e da ausência (tipo, nunca resultado, CID ou valor). **A confirmar com o advogado:** se o tipo de ausência (ex.: atestado) pode ficar no dossiê; se não, tirar o campo. **Falta:** front do desligamento e do dossiê (entra no prompt do Design), release de backend, `graphify update`.

**Aberto:** telas do calendário e da conferência (fase 3 front); onboarding (modelos de checklist sobre o motor, só após validação); cargos versionados (ver [backlog-produto.md](backlog-produto.md)); edição livre de template de checklist (fase 5, depois).
