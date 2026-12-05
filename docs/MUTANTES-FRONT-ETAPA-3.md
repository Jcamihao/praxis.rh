# Mutantes do front, etapa 3 (Ponto, Ausências e ações do Início)

Data: 2026-12-05. Branch `feat/front-alinhamento`. Revisor: sonnet.

Regra: um mutante por vez, só os specs afetados, restauração por `git checkout -- <arquivo>` e árvore limpa depois de cada um. Execução: `npx ng test --watch=false --include <pasta>` com `nice -n 19`, `NODE_OPTIONS=--max-old-space-size=1024` e Node 22.23.3.

"Sobreviveu na suíte do dev" quer dizer: a suíte que o dev entregou (376 testes) não tinha teste que cobrisse o comportamento. Conferi isso por leitura dos specs (não rodei a suíte antiga contra cada mutante). Onde o comportamento nem existia (M10), o mutante é a regra que faltava.

| ID | Mutante | Arquivo | Resultado na suíte final | Na suíte do dev |
|---|---|---|---|---|
| M1 | Aceitar pedido sem chamar a rota (Ausências) | tela-ausencias.service.ts | MORTO (3 falhas) | já havia teste de chamada |
| M2 | Aceitar pedido sem chamar a rota (Início) | tela-inicio.service.ts | MORTO (4 falhas) | sem teste de ação no Início: sobrevivia |
| M3 | 409 ignorado (mensagemDeFalha só trata 400) | mensagem-erro.ts | MORTO (2 falhas) | sem teste de 409: sobrevivia |
| M4 | Janela do calendário com 42 dias | ausencias.ts | MORTO (4 falhas) | coberto |
| M5 | Janela começa no dia 2 | ausencias.ts | MORTO (1 falha) | coberto |
| M6 | Sinal do banco invertido (barraBanco) | ponto.ts | MORTO (1 falha) | coberto |
| M7 | Sinal do texto do saldo invertido | ponto.ts | MORTO (3 falhas) | coberto |
| M8 | "Hoje" em UTC (hojeSaoPaulo) | ausencias.ts | MORTO (1 falha) | coberto |
| M9 | Mês atual em UTC (mesAtualSaoPaulo) | ponto.ts | MORTO (1 falha) | SOBREVIVIA: ganhou teste |
| M10 | Desfazer visível em pedido já iniciado | ausencias.ts (podeDesfazerDecisao) | MORTO (3 falhas) | regra não existia: ganhou regra e teste |
| M11 | Erro de Ponto sem tentar de novo | tela-ponto.html | MORTO (1 falha) | coberto |
| M12 | Erro de Ausências sem tentar de novo | tela-ausencias.html | MORTO (1 falha) | coberto |
| M13 | 403 de módulo sem mensagem | mensagem-erro.ts | MORTO (2 falhas) | coberto pelo spec de Pessoas (pasta que não rodei neste mutante); sem teste nas telas novas |
| M14 | Ajuste sem `ajustada: true` | acoes-ponto.use-cases.ts | MORTO (1 falha) | SOBREVIVIA: ganhou spec do use-case |
| M15 | Recusar sem corpo `{}` | repositorio-ausencias.http.ts | MORTO (1 falha) | SOBREVIVIA: ganhou spec do adaptador HTTP |
| M16 | Lembrar de Ponto sem chamar a rota | tela-ponto.service.ts | MORTO (1 falha) | coberto |
| M17 | Classe de valor negativo do banco sempre falsa | tela-ponto.html | MORTO (1 falha) | SOBREVIVIA: ganhou teste das barras e do valor negativo |

Resumo: 17 mutantes, 17 mortos na suíte final. Quatro sobreviveram de fato (M9, M14, M15, M17) e cada um ganhou teste; M10 expôs uma regra faltando (Desfazer depois do início do pedido devolve 409 na API).

Defeitos achados fora dos mutantes, corrigidos nesta revisão:
- A tela Início nunca mostrava o aviso das ações (aceitou, lembrou, 409, 403, 429): o texto era gravado no estado e nenhum elemento o exibia.
- O teste unitário que esperava o aviso usava `whenStable`, que espera o temporizador de 2,4 s e deixa o aviso sumir antes da checagem; os testes novos esperam só os microtarefas.
