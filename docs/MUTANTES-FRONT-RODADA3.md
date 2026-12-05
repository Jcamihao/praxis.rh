# Mutantes do front, Rodada 3

Revisão de 2026-12-05. Cada mutante altera uma linha de código de produção, roda os specs da área (`ng test --watch=false --include <área>`, Node 22) e a linha volta ao original. "Morto" quer dizer que algum spec ficou vermelho.

| #   | Mutante                                                                       | Arquivo                        | Resultado                                                                                                                                                      |
| --- | ----------------------------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Pedido de ausência enviado com o tipo fixo FERIAS, ignorando o tipo escolhido | `dialogo-novo-pedido.ts`       | Morto: "emite o pedido com datas ISO e omite o motivo em branco" (1 de 49 falhou)                                                                              |
| M2  | 403 ao apagar lembrete deixa de mostrar o aviso (`=== 403` vira `=== 999`)    | `tela-lembretes.service.ts`    | Morto: "403 ao apagar mostra o aviso do design e permite marcar como concluído" (1 de 23)                                                                      |
| M3  | Apagar ajuste de banco sem confirmação (confirma já ao pedir)                 | `tela-ponto-pessoa.service.ts` | Morto: "apagar ajuste pede confirmação e só apaga no botão Apagar ajuste" (1 de 47)                                                                            |
| M4  | Desfazer da remoção de feriado cadastra outra data                            | `tela-ponto-pessoa.service.ts` | **Sobreviveu** (47 de 47 verdes). Corrigido com o spec "Feriados: Desfazer cadastra o mesmo feriado de volta"; com o spec novo o mutante morre (1 de 48 falha) |
| M5  | Sinal do saldo invertido em `formatarSaldo`                                   | `ponto.ts`                     | Morto (5 specs falharam)                                                                                                                                       |
| M6  | "Hoje" calculado em UTC em vez de America/Sao_Paulo                           | `data-sao-paulo.ts`            | Morto: "usa o dia civil de São Paulo, não o UTC" (1 de 45)                                                                                                     |

Mutante de backend, jornada padrão: `JORNADA_PADRAO.diasUteis` de 62 para 127 (segunda a domingo) em `backend/src/ponto/regras/jornada.ts` derruba `jornada.spec.ts` (1 de 3). Sem o mutante, 3 de 3.

Não rodados: mutantes por e2e (os specs unitários já os matam) e mutantes dos diálogos no celular.
