# DP (saúde ocupacional, afastamentos, checklists)

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Detalhe: `docs/superpowers/specs/2026-12-07-dp-backend-design.md`, `2026-12-11-dp-fase-2-design.md`.

**Pronto (produção):** fase 1 (checklists por evento, motor de afastamentos); fase 2 (ASO, CAT, PGR com assinatura eletrônica simples, só ADMIN assina; periodicidade; feriados na CAT; DP-12); front do DP (painel, afastamentos, ASO, CAT, PGR, checklists, periodicidade, lembretes).

**Pronto na develop:** fase 3 backend (calendário de obrigações `ObrigacaoCalendario`, máquina A_FAZER→CONFERIDO→TRANSMITIDO; conferência antes do fechamento com scorecard e `IndicadorMes`); pendências do DP com destino no front.

**Em andamento, não integrado:** fase 4 (desligamento assistido H e dossiê) na branch local `feat/dp-fase-4`: design, plano de 9 tasks, tabela `DesligamentoProcesso` com migration e regras puras do desligamento. Sem conferência, sem push. Decisão do dono (2026-12-17): fica fora da develop até estar pronta.

**Aberto:** telas do calendário e da conferência (fase 3 front); onboarding (modelos de checklist sobre o motor, só após validação); cargos versionados (ver [backlog-produto.md](backlog-produto.md)); edição livre de template de checklist (fase 5, depois).
