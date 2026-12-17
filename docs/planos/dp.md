# DP (saúde ocupacional, afastamentos, checklists)

Detalhe: `docs/superpowers/specs/2026-12-07-dp-backend-design.md`, `2026-12-11-dp-fase-2-design.md`, planos `2026-12-10-dp-fase-1.md` e `2026-12-11-dp-fase-2.md`.

## Pronto (produção)
- **Fase 1:** checklists por evento (`Checklist`, `ChecklistPasso`, `ChecklistParametro`; checklist vencido vira pendência) e motor de afastamentos.
- **Fase 2:** ASO, CAT, PGR com assinatura eletrônica simples (só ADMIN assina), periodicidade, feriados na CAT, DP-12.
- Front do DP: painel, afastamentos, ASO, CAT, PGR, checklists, periodicidade, lembretes.

## Pronto (develop — só sobe com o próximo deploy)
- **Fase 3 (backend):** calendário de obrigações (E: `ObrigacaoCalendario`, máquina A_FAZER→CONFERIDO→TRANSMITIDO, só regras DIA_DO_MES_SEGUINTE materializam) e conferência antes do fechamento (G: scorecard derivado com severidade + `IndicadorMes` registrado pelo escritório). Deviação de E acordada no ciclo: não duplica o item 11 dos conectores (tabela `OBRIGACOES` + fonte de pendência já na develop; E só guarda o estado por empresa/mês); calendário de pessoas fica nas pendências/fontes existentes.

## Aberto
- **Fase 3 (front):** telas do calendário e da conferência (decisão do ciclo: só backend primeiro).
- **Fase 4:** desligamento assistido (H) e dossiê do colaborador.
- **Onboarding:** novos modelos de checklist **sobre o motor existente** (prazo relativo à admissão D-3 a D33, responsável por pessoa e papel, ferramenta, observação), com template parametrizável (offsets e liga/desliga). Só depois das conversas de validação (ver `backlog-produto.md`).
- Cargos versionados e faixas (ver `backlog-produto.md`).
- Edição livre de template de checklist: fase 5, depois.
