# Mutantes dos Lembretes (backend)

Revisao de seguranca do item Lembretes. Cada mutante altera uma linha (codigo ou banco), roda as 6 suites (regras, dto, service, e2e lembretes, e2e RLS, e2e grants) e restaura. "Caiu" = teste que falhou.

| # | Mutante | Resultado | Teste que caiu |
|---|---|---|---|
| M1 | `obter` sem `escritorioId` no where | morto | service.spec: concluir de outro escritorio = 404 |
| M2 | AAD do titulo com escritorio fixo `'x'` | SOBREVIVEU, depois morto | novo: service.spec "titulo cifrado com o AAD canonico Lembrete\|titulo\|id\|escritorioId" |
| M3 | removida checagem 403 de apagar | morto | service.spec "analista que nao criou recebe 403"; e2e "ANALISTA que nao criou: 403" |
| M4 | `NO FORCE ROW LEVEL SECURITY` | morto | rls.e2e "ENABLE e FORCE ativos e a policy existe" |
| M5 | GRANT UPDATE em `criadoPorId` | morto | rls.e2e "UPDATE de criadoPorId e negado"; grants.e2e "UPDATE so em ... (todas as colunas)" |
| M5b | GRANT UPDATE na tabela inteira | morto | rls.e2e e grants.e2e "UPDATE negado na tabela inteira" |
| M6 | titulo concatenado no alvo da auditoria | morto | service.spec "auditoria CRIOU ... sem o titulo"; e2e "auditoria sem titulo" |
| M6b | mensagem 400 do titulo ecoa o valor | SOBREVIVEU, depois morto | novo: regras.spec "tituloValido (mensagem)" |
| M7 | resumo declarado depois de `:id` | equivalente | nao existe `GET /lembretes/:id`; so PATCH, POST e DELETE levam `:id`, entao a ordem nao colide. Mantida a ordem do contrato. |
| M8 | atrasado tambem para concluido | morto | regras.spec "concluido nunca e atrasado" |
| M9a | fuso UTC em `estaAtrasado` | SOBREVIVEU, depois morto | novo: regras.spec "usa o dia de Sao Paulo, nao o de UTC" |
| M9b | fuso UTC no `resumo` | SOBREVIVEU, depois morto | novo: service.spec "resumo no fuso de Sao Paulo" |
| M10 | PATCH vazio aceito | morto | service.spec "sem titulo nem data = 400"; e2e "corpo vazio: 400" |
| M11 | `console.log(titulo)` em criar | SOBREVIVEU (sem teste), depois morto | novo: service.spec "titulo fora de log" |

Sobreviventes (M2, M6b, M9a, M9b, M11) receberam teste proprio e foram re-rodados: todos caem agora. Commit dos testes: ver `git log` (test(lembretes): testes que matam mutantes sobreviventes e teste de titulo fora de log).
