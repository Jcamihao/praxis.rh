# Conectores (itens entre módulos)

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Planos: `docs/superpowers/plans/2026-12-16-conectores-*.md`. Telas: `docs/PROMPT-CLAUDE-DESIGN-CONECTORES-E-ADMISSOES.md`.

**Pronto na develop:** backend dos itens 1 a 18; front das etapas 0 a 6 (peças compartilhadas, pendências sugeridas, Início, Pessoas, Ponto, Folha, candidato) e conferência de contrato front x backend (`docs/pesquisas/2026-12-17-contrato-front-backend.md`). Verificado em 2026-12-17: `ng build` passa e 50 specs tocados (318 testes) passam; um teste do Ponto é lento (4,9 s de 5 s).

**NÃO verificado:** telas no navegador; lint, format e e2e do front; diff dos 29 commits lido linha a linha; integração real com o backend.

**Descartado em 2026-12-17 (decisão do dono):** a branch `feat/front-conectores` (tokens do design e 6 componentes soltos); o design novo foi feito sem eles.
