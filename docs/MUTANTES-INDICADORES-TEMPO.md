# Mutantes: tempo da admissao e links sem abertura

Data: 2026-12-09. Um mutante por vez, aplicado no arquivo de producao e restaurado com `git checkout -- <arquivo>`. Estado do git conferido depois de cada um (limpo).

Specs: `tempo-admissao.spec.ts`, `recalcular-estado.spec.ts`, `inicio.spec.ts` (unitarios) e `test/admissoes-tempo.e2e-spec.ts` (e2e com Postgres descartavel).

| # | Mutante | Arquivo | Unitario | E2E | Veredito |
|---|---|---|---|---|---|
| 1 | JANELA_TEMPO_DIAS 30 -> 20 | tempo-admissao.ts | morto | morto | morto |
| 2 | sem `lte: agora` na janela | admissoes.service.ts | morto | morto | morto |
| 3 | `criadoEm lt` -> `lte` no corte da admissao | admissoes.service.ts | morto | vivo | morto (so unitario) |
| 4 | `gte` -> `gt` no corte do link | admissoes.service.ts | morto | vivo | morto (so unitario) |
| 5 | sem filtro `status != COMPLETA` no updateMany | recalcular-estado.ts | morto | nao rodado | morto |
| 6 | dadosDaMudanca sempre com completaEm | recalcular-estado.ts | morto | nao rodado | morto |
| 7 | mediana par `meio-1` -> `meio` | tempo-admissao.ts | morto | morto | morto |
| 8 | sem `usadoEm` no OR do link | admissoes.service.ts | morto | morto | morto |
| 9 | sem `take` (teto de 2000) | admissoes.service.ts | morto | nao rodado | morto |
| 10 | sem `escritorioId` no filtro de semAbrirLink | admissoes.service.ts | morto | vivo | **equivalente em runtime (RLS)**; morto pelo unitario, que confere o `where` |

## Notas

- Os mutantes 3, 4 e 10 sobrevivem no e2e porque nenhum caso cai exatamente na fronteira de milissegundos ou porque o RLS isola o escritorio. Por isso o teste que os mata e o unitario, que confere o `where` exato.
- Mutante 10 e equivalente em runtime: a policy `tenant_isolation` de `Admissao` ja restringe a consulta ao escritorio do contexto. Mesmo assim o filtro explicito fica, como defesa em profundidade e como exige o contrato.
- Nenhum sobrevivente exigiu teste novo: todos morreram no unitario.
- Os e2e com "nao rodado" foram omitidos de proposito: a regra ja esta coberta pelo unitario.
