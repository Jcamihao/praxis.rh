# Mutantes do front (2026-12-04)

Regra: um mutante por vez, só a spec afetada, restauração por `git checkout -- <arquivo>`. Execução: `npx ng test --watch=false --include <spec>` com `nice -n 19 ionice -c3 taskset -c 0,1` e `NODE_OPTIONS=--max-old-space-size=1024`.
Conferido por: agente principal, 2026-12-04. Árvore limpa antes de cada mutante e depois do último.

## Linhas de base (sem mutante)
| Spec | Resultado |
|---|---|
| acoes-permitidas.spec.ts | 4/4 verdes |
| modelo-documentos.spec.ts | 8/8 verdes |
| tela-detalhe-admissao.spec.ts | 12/12 verdes |
| guardas.spec.ts | 11/11 verdes |
| tela-lista-admissoes.spec.ts | 11/11 verdes |
| status-admissao.spec.ts | 1/1 verde |

## Resultados

| ID | Mutante | Arquivo alterado | Spec | Resultado |
|---|---|---|---|---|
| M1 | acoesPermitidas: EXPORTADA deixa exportar sem aviso ("nao" no lugar de "novamente") | admissoes/dominio/acoes-permitidas.ts | acoes-permitidas.spec.ts | MORTO (1 falha, 3 passam) |
| M2 | validarModelo: limite 21 em vez de 20 | empresas/dominio/modelo-documentos.ts | modelo-documentos.spec.ts | MORTO (3 falhas, 5 passam) |
| M3 | Cancelar sem confirmação (botão chama cancelarAdmissao direto) | admissoes/apresentacao/tela-detalhe-admissao.html | tela-detalhe-admissao.spec.ts | MORTO (1 falha, 11 passam) |
| M4 | Exportar sem diálogo na primeira vez | admissoes/apresentacao/tela-detalhe-admissao.ts | tela-detalhe-admissao.spec.ts | MORTO (2 falhas, 10 passam) |
| M5 | 429 sem desabilitar (condição trocada por `if (false)`) | admissoes/apresentacao/tela-detalhe-admissao.ts | tela-detalhe-admissao.spec.ts | MORTO (2 falhas, 10 passam) |
| M6 | Guardas sempre liberam (`return true` nas duas guardas) | auth/apresentacao/guardas.ts | guardas.spec.ts | MORTO (5 falhas, 6 passam) |
| M7 | "Nova admissão" fora do hero (removido do cabeçalho) | admissoes/apresentacao/tela-lista-admissoes.html | tela-lista-admissoes.spec.ts | MORTO (1 falha, 10 passam) |
| M8 | Formas de status removidas (`formaDoStatus` devolve vazio) | admissoes/apresentacao/tela-lista-admissoes.ts | tela-lista-admissoes.spec.ts | MORTO (1 falha, 10 passam) |

## Sobreviventes
- M8 sobreviveu em `status-admissao.spec.ts` (1 de 1 passa): essa spec testa o mapa status para forma, não a classe aplicada na tela. Morto pela spec da lista. Não precisou de teste novo.
- Nenhum mutante sobreviveu na spec principal. Nenhum teste novo foi escrito nesta rodada, logo nenhum commit de teste.

## Equivalentes
- Nenhum mutante identificado como equivalente.

## Números
- Mortos: 8 de 8 (na spec principal de cada um).
- Sobreviventes na spec principal: 0.
- Sobreviventes em spec secundária: 1 (M8 em status-admissao.spec.ts), morto pela spec principal.

## NÃO verificado
- Mutantes fora desta lista (ex.: lógica do CSV, filtros de data, interceptor de sessão em outros pontos).
- Mutantes no backend.
- Mutantes testados pela pilha e2e (só unitários).
