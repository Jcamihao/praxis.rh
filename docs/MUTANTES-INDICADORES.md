# Mutantes dos Indicadores de admissão (GET /admissoes/indicadores)

Data: 2026-12-05. Executado pelo agente principal (Claude), sem subagente, porque o trecho é pequeno e é só contagem, sem dado cifrado.

Método: para cada mutante, alterar uma linha do código de produção, rodar os 4 arquivos de teste do trecho (`indicadores.spec.ts`, `painel.spec.ts`, `estado-admissao.spec.ts`, `admissoes.controller.spec.ts`, 44 testes, verdes sem mutação), registrar se algum teste caiu e restaurar o arquivo. A árvore ficou limpa ao final.

| Mutante | Arquivo | Alteração | Resultado |
|---|---|---|---|
| M01 | admissoes.service.ts | contagem de abertas sem `escritorioId` | morto (1 falha) |
| M02 | admissoes.service.ts | `gte` vira `gt` no início da janela | morto (2) |
| M03 | admissoes.service.ts | `lte` vira `lt` no fim da janela | morto (1) |
| M04 | painel.ts | `DIAS_VENCIMENTO` 7 vira 8 | morto (3) |
| M05 | admissoes.service.ts | contagem de documentos sem `escritorioId` | morto (1) |
| M06 | admissoes.service.ts | documentos contados com status `PENDENTE` em vez de `ENVIADO` | morto (1) |
| M07 | admissoes.service.ts | documentos sem o filtro de admissão aberta | morto (1) |
| M08 | admissoes.service.ts | `abertas` e `comecamEm7Dias` trocados na resposta | morto (1) |
| M09 | painel.ts | "hoje" da janela pelo dia UTC em vez de São Paulo | morto (2) |
| M10 | estado-admissao.ts | `ESTADOS_ABERTOS` passa a incluir os finais | morto (3) |
| M11 | painel.ts | início da janela em hoje+1 | morto (5) |
| M12 | painel.ts | fim da janela em hoje (sem +dias) | morto (2) |

Resultado: 12 de 12 mortos, nenhum sobrevivente.

Não verificado: os e2e (`admissoes-indicadores.e2e-spec.ts`) não foram rodados nesta sessão, porque o Docker não está integrado ao WSL e não há Postgres. Portanto a RLS da contagem de documentos pelo join com `admissao` e a ordem da rota antes de `GET /admissoes/:id` seguem cobertas só pelos e2e da entrega anterior (8/8 reportados pelo agente de então, não refeitos por mim). Os mutantes de controller (`@SEM_CACHE`, ordem das rotas) também não foram feitos, pois dependem do e2e.
