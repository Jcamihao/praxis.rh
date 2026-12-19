# Piloto pago do praxis.rh (2 a 3 empresas)

Data de referência: 2026-12-19. Status: **RASCUNHO para o dono e para o advogado. Nada disto foi enviado a empresa alguma.**
Frente 6 do plano `docs/superpowers/plans/2026-12-19-prontidao-comercial.md`.

## Objetivo

Aprender com uso real, não faturar. O piloto responde três perguntas:

1. A empresa consegue sair da planilha e usar o Starter Pack (Pessoas, Admissão, Férias, Ponto) no dia a dia?
2. Os dados, o suporte e a operação aguentam uso de cliente pagante sem incidente?
3. A empresa pagaria para continuar? (critério go/no-go em `metricas-e-criterios.md`)

Receita do piloto é consequência, não meta. Preço e cobrança são decisões do dono (ver abaixo).

## Ordem para começar

1. Conferir o que está pronto e o que bloqueia (seções abaixo). Nada começa com dado real antes dos bloqueios de dado estarem resolvidos.
2. Dono decide as pendências de preço, cobrança e contrato (`condicoes-do-piloto.md`).
3. Advogado revisa `condicoes-do-piloto.md` e os documentos de `docs/legal/`.
4. Selecionar empresas com `selecao-de-empresas.md`. Ter 3 candidatas para fechar 2.
5. Assinar termo de piloto e DPA com cada empresa antes de qualquer dado pessoal.
6. Implantar com `implantacao-assistida.md` (dias 0 a 14).
7. Operar com `suporte-e-operacao.md`; medir com `metricas-e-criterios.md` (`consultas-metricas.sql`).
8. Entrevista semanal e backlog com `aprendizado-e-feedback.md`.
9. Dia 60: go/no-go.

## Arquivos

| Arquivo | Para quê |
|---|---|
| `selecao-de-empresas.md` | Perfil, exclusão, abordagem, roteiro de 20 min, registro |
| `condicoes-do-piloto.md` | Proposta de condições (rascunho para o advogado) |
| `implantacao-assistida.md` | Checklist por empresa em dias; carga de pessoas (não existe importação) |
| `suporte-e-operacao.md` | Canal, severidade, incidente, relato de bug, manutenção |
| `metricas-e-criterios.md` | O que medir, como medir sem dado pessoal, go/no-go, tabela semanal |
| `consultas-metricas.sql` | Consultas só com contagens e datas. Validado em Postgres 16 descartável |
| `aprendizado-e-feedback.md` | Entrevista semanal, registro de pedidos, priorização, retrospectiva |

## O que já está pronto (conferido em HANDOFF e no código)

- Backend em produção na v0.6.1, com 75 migrations aplicadas (`docs/HANDOFF.md`, atualização 2026-12-19 noite 3). Front em produção na v0.5.9.
  - Divergência: `docs/PLANOS.md` ainda diz backend v0.5.6. O HANDOFF é mais recente; vale ele.
- Starter Pack e extras (Folha, DP) por escritório: `escritorio:criar --extras`, `escritorio:modulo` (HANDOFF, fatia 1b).
- Convite de usuário por link de 72 horas, uso único, só hash guardado (`backend/src/convite`, HANDOFF fatia 1a).
- Admissão digital, Pessoas, Férias, Ponto por exceção e ajuste tardio (plano em `docs/planos/`).
- Auditoria de ações (`backend/prisma/schema.prisma`, modelo `Auditoria`).
- Scripts de operação (backup, restauração em teste, monitor, cron de testes vencidos) em `ops/`, provados em Postgres descartável. **Nada foi instalado na VPS** (`docs/OPERACAO.md`, seção 2).

## O que BLOQUEIA o piloto

Marcação: **[dado real]** = bloqueia receber dado pessoal de verdade. **[contrato]** = bloqueia assinar. **[piloto sem teste]** = só bloqueia se houver conta de teste.

| # | Bloqueio | Tipo | Referência |
|---|---|---|---|
| 1 | Backup automático instalado na VPS e primeiro restauração testada | [dado real] | `docs/OPERACAO.md` seções 2 e 4; `ops/backup/` |
| 2 | Destino da cópia do backup fora da VPS (decisão do dono) | [dado real] | `docs/OPERACAO.md` seção 5; `docs/legal/subprocessadores.md` |
| 3 | Cópia da chave mestra (`PRAXIS_RH_MASTER_KEY`) guardada fora da VPS. Sem ela, dado cifrado é irrecuperável | [dado real] | `docs/OPERACAO.md` seção 6 |
| 4 | Documentos LGPD revisados pelo advogado. O README legal diz "não publicar sem revisão" | [contrato] [dado real] | `docs/legal/README.md` (ordem de publicação) |
| 5 | DPA assinado antes do primeiro cadastro com dado real | [contrato] | `docs/legal/dpa-contrato-de-tratamento-de-dados.md` |
| 6 | Achado de cifra: e-mail do candidato em claro. Corrigir ou aceitar por escrito antes de dado real | [dado real] | `docs/legal/README.md` (recomendação); `docs/legal/inventario-de-dados.md` (seção Achados) |
| 7 | Rotina de eliminação não existe. Antes do piloto, precisa de procedimento manual de devolução e eliminação ao fim | [contrato] | `docs/legal/retencao-e-eliminacao.md` |
| 8 | Aviso ao candidato na primeira tela do app | [dado real] | `docs/legal/aviso-de-privacidade-candidato.md`. **NAO verificado** se já está no app publicado |
| 9 | Telas de usuários e aceite de convite estão na develop (fatia 4), não na v0.5.9. Sem elas, convidar usuários depende de terminal ou API | [piloto] | `docs/HANDOFF.md` (fatia 4); `docs/PLANOS.md` |
| 10 | Front com tratamento do 402 (teste encerrado) publicado. A v0.5.9 não trata o 402 | [piloto sem teste] | `docs/HANDOFF.md`; `frontend/src/app/funcionalidades/auth/apresentacao/tela-login/tela-login.service.ts:45` (na develop) |
| 11 | Cron de testes vencidos instalado (serviço `jobs`) | [piloto sem teste] | `ops/jobs/`; `docs/HANDOFF.md` (achado do cron) |
| 12 | Carga de pessoas: não há importação por planilha. Entrada manual ou CSV como item de produto | [piloto] (depende do tamanho da empresa) | `implantacao-assistida.md`, seção 4 |

Não é bloqueio, mas precisa de decisão: validações do advogado trabalhista e do contador (`docs/validacoes/`). Desconto em folha, PIX e exportação para contabilidade ficam **fora** do piloto (ver `condicoes-do-piloto.md`).

## Decisões pendentes do dono

- DECISAO PENDENTE DO DONO: preço do piloto. Opção recomendada: valor fixo mensal por conta, por prazo fechado, com desconto declarado. Valor não definido neste documento.
- DECISAO PENDENTE DO DONO: como cobrar sem gateway. Opção recomendada: PIX ou boleto manual, com nota ou recibo emitido pelo dono, sem integração no produto.
- DECISAO PENDENTE DO DONO: quem assina o termo de piloto pela praxis. Opção recomendada: o dono, com revisão do advogado.
- DECISAO PENDENTE DO DONO: horário e canal de suporte (`suporte-e-operacao.md`).
- DECIDIDO (dono, 2026-12-19): o encarregado (LGPD) é o próprio dono, no piloto, com o canal tech.praxis.hq@gmail.com. Falta o nome completo para os documentos (`docs/legal/politica-de-privacidade.md`).
- DECISAO PENDENTE DO DONO: destino da cópia do backup fora da VPS e onde guardar a cópia da chave mestra.
- DECISAO PENDENTE DO DONO: o piloto entra com Folha ou só com o Starter Pack? Opção recomendada: só Starter Pack. Folha e DP entram como extra só se a empresa usar.

## NAO verificado

- Se a v0.6.1 em produção está igual à develop no que o piloto usa (só a conferência do HANDOFF).
- Se o aviso do candidato (bloqueio 8) e o front de convite (bloqueio 9) estão publicados.
- Logs do backend sem dado pessoal (`docs/planos/plataforma-e-operacao.md`, item de logs ainda aberto).
- Nenhum teste com empresa real. Nenhuma conversa com empresa foi feita.
