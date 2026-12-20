# Plano do billing com gateway: assinatura, fatura, webhook e acesso por situação

> **Para quem executa:** um subagente por tarefa, nesta ordem (haiku implementa, sonnet revisa, o agente principal confere). **Dinheiro, acesso e credencial são itens de segurança: revisor sonnet sempre.** Regras de máquina leve do dono valem. Testes em um fuso e só dos arquivos tocados.

**Data:** 2026-12-19. **Base:** `develop`. **Spec de base:** `docs/escala/cobranca-e-autoatendimento.md` (seções 4 a 8 e 15). Este plano a substitui onde houver conflito.

**Decisões do dono (2026-12-19):** (B) cobrança por **gateway**, não manual. Régua de inadimplência, contada em dias corridos a partir do vencimento da fatura: **dias 0 a 2: aviso, tudo liberado; dias 2 a 5: somente leitura (sem escrita); a partir do dia 5: bloqueio.** (Interpretação do agente de "corta leitura": corta a **escrita** e mantém a leitura; **confirmar com o dono**.) Conta criada pelo terminal no piloto (sem autoatendimento agora).

**Pendente do dono:** qual gateway (recomendação: Asaas, em sandbox primeiro); preço do Starter Pack e extras; nota fiscal; se a conta bloqueada ainda pode **exportar** os próprios dados (recomendação: sim, a exportação permanece, por ser dado da empresa; confirmar quando houver advogado). A parte legal está em espera, mas a régua de bloqueio afeta o acesso a dados pessoais: registrar no `docs/legal/` depois.

## Restrições globais

- Clean Architecture/Clean Code/SOLID; **só uma camada fala com o gateway** (porta `GatewayPagamento` no domínio, adaptador na infra). O resto do app pergunta a essa camada.
- Nenhum dado de cartão, nenhuma chave de API ou segredo no banco, no log, na resposta, na auditoria ou no repositório. A chave do gateway vem de variável de ambiente (`PRAXIS_RH_GATEWAY_*`), no `.env.production`.
- Identidade do escritório vem sempre do token (rotas autenticadas) ou da referência do gateway conferida no banco (webhook), nunca do corpo do evento.
- Gravação: três resultados (persistiu, não persistiu comprovadamente, desconhecido); no desconhecido não repete. Chamada de rede fora de transação. Falha auxiliar depois do commit não desfaz o sucesso.
- Valor em **centavos inteiros**. Datas de vencimento em **dia civil de São Paulo**.
- Migrations: toda migration com UPDATE/DELETE de dado em tabela com FORCE RLS solta e refaz a trava (guard `migracoes-dados-rls.spec.ts`). **Ensaio de migração obrigatório antes do release** (`backend/scripts/ensaio-migracao`, com uma linha de semente em cada tabela nova).

## Revisão de foco

1. Webhook repetido ou fora de ordem (PAGA depois de VENCIDA, CANCELADA depois de PAGA): o estado final tem que ser o correto e sem duplicar efeito.
2. Webhook forjado (sem assinatura ou token errado) e corpo que tenta apontar para outro escritório: nunca muda estado.
3. Fronteiras da régua: exatamente no vencimento, 2 dias, 5 dias; virada de dia em São Paulo; fatura paga no dia 4 volta tudo a liberado na hora.
4. Conta em SOMENTE_LEITURA: o GET funciona e qualquer POST/PUT/PATCH/DELETE responde 402; o logout, o refresh e a exportação continuam; o job e a CLI não são afetados.
5. Conta BLOQUEADA ainda precisa ver "como regularizar" (link da fatura) sem sessão: a tela e o e-mail levam o link do gateway, nunca dado do cliente.
6. Duas faturas abertas ao mesmo tempo (mês atrasado + mês novo): vale a mais antiga em atraso.
7. Falha do gateway (fora do ar, timeout): a conta **não** é bloqueada por erro de consulta; só por fato (fatura vencida registrada).

---

## Tarefa E1: regra pura de situação de acesso (sem banco, sem gateway)

**Arquivos:** `backend/src/cobranca/dominio/situacao-de-acesso.ts` (+ spec).
**Interface:** `situacaoDeAcesso(entrada: { testeAte: Date | null; faturaVencidaMaisAntigaEm: Date | null; assinaturaCanceladaAte: Date | null }, agora: Date): { acesso: 'LIBERADO' | 'AVISO' | 'SOMENTE_LEITURA' | 'BLOQUEADO'; diasDeAtraso: number; motivo: 'TESTE_ENCERRADO' | 'ASSINATURA_ATRASADA' | 'ASSINATURA_CANCELADA' | null }`. Constantes nomeadas `DIAS_DE_AVISO = 2` e `DIAS_ATE_BLOQUEIO = 5`. Teste ativo vence como hoje (`teste/teste-encerrado.ts`); cancelada vence depois.
**Testes:** cada estado, as fronteiras (0, 1, 2, 3, 4, 5, 6 dias), virada de dia em São Paulo (TZ UTC, America/Sao_Paulo, Asia/Tokyo), teste ativo com fatura vencida, cancelada.
- [ ] Testes primeiro; implementar; pronto quando as fronteiras passam nos 3 fusos.

## Tarefa E2: modelo de dados, migration e RLS

**Arquivos:** `backend/prisma/schema.prisma` e nova migration `..._cobranca`; spec de RLS no padrão existente.
**Tabelas:** `Assinatura` (id, escritorioId, plano, situacao CHECK TESTE/ATIVA/CANCELADA, periodoAte, gatewayClienteRef, canceladaEm), `Fatura` (id, assinaturaId + escritorioId FK composta, competencia date, valorCentavos > 0, vencimentoEm date, situacao CHECK ABERTA/PAGA/VENCIDA/CANCELADA, gatewayRef único, urlPagamento, pagaEm; único (assinaturaId, competencia)), `EventoPagamento` (id, eventoExternoId **único**, tipo, escritorioId nulo, faturaId nulo, corpoHash, recebidoEm, processadoEm). RLS FORCE por escritório em Assinatura e Fatura; `EventoPagamento` só pelo papel do job/webhook (política restrita por GUC do processo, como `teste_vencido_lookup`). Papel app: sem UPDATE em colunas que o app não deve mudar.
**Pronto quando:** migration aplica no ensaio sobre v0.6.3 com linha em cada tabela; teste de RLS prova isolamento entre escritórios; `migracoes-dados-rls.spec.ts` verde.

## Tarefa E3: porta e adaptador do gateway (sandbox)

**Arquivos:** `backend/src/cobranca/dominio/gateway-pagamento.ts` (porta), `backend/src/cobranca/infra/<gateway>.gateway.ts` (adaptador), spec com espião no método privado de request.
**Porta:** `criarCliente`, `criarCobranca` (devolve gatewayRef e urlPagamento), `consultarCobranca(gatewayRef)`, `validarWebhook(cabecalhos, corpoBruto): EventoValidado | null`. Timeout e uma tentativa com recuo; nenhum erro vaza segredo.
**Antes de codar:** o implementador lê a documentação oficial do gateway escolhido (autenticação, webhook, assinatura/token do webhook, sandbox) e **registra no plano cada fato conferido com o link**; nada de memória.
**Pronto quando:** cria cliente e cobrança no sandbox (com a chave de teste do dono, fora do repositório) e a validação de webhook rejeita token errado.

## Tarefa E4: webhook idempotente

**Rota:** `POST /pagamentos/webhook/:gateway`, `@Publica`, rate limit por IP, corpo bruto preservado. Fluxo da spec (seção 6): valida assinatura; grava `EventoPagamento` (único por `eventoExternoId`; repetido responde 200 sem efeito); só então consulta a cobrança no gateway e atualiza a `Fatura` pelo estado **consultado**; responde 5xx se não gravou. Matriz de papéis: rota pública anotada (`matriz-papeis`).
**Testes (integração, banco descartável):** evento duplicado, fora de ordem, assinatura inválida (401), evento de cobrança desconhecida (200 e ignorado), tentativa de apontar outro escritório, falha do gateway na consulta (5xx e nada muda).

## Tarefa E5: aplicar a régua no acesso

**Arquivos:** `jwt-auth.guard.ts`/`sessao.service.ts` (mesmo ponto do teste), novo guard de escrita para SOMENTE_LEITURA, exceções `ASSINATURA_ATRASADA`/`ASSINATURA_CANCELADA` (402 com `codigo` e, quando houver, `urlPagamento`). SOMENTE_LEITURA bloqueia métodos não seguros, com lista de exceções nomeada (sair, renovar, exportação). Tabela de situação por escritório vem de consulta única por requisição, em cache curto (1 minuto) para não pesar; **o cache nunca estende o acesso além de 1 minuto**.
**Testes:** e2e por situação (LIBERADO, AVISO, SOMENTE_LEITURA, BLOQUEADO), matriz com uma rota de cada método, pagamento restaura na hora.

## Tarefa E6: faturas, régua automática e e-mails

**Job** `cobranca:gerar-faturas` (mensal, idempotente por competência) e `cobranca:reconciliar` (diário, com trava e só contagens; compara faturas ABERTA/VENCIDA com o gateway e alerta divergência). E-mails (fatura gerada, lembrete 3 dias antes, vencida, dia 2 "vira somente leitura", dia 5 "bloqueada", paga) e **drenagem agendada da fila de e-mail** (hoje só o ADMIN drena; ver `docs/escala/limites-conhecidos-de-escala.md`). Compose `jobs` e crontab do `ops/` ganham as linhas novas.

## Tarefa E7: front

Aviso na moldura (fatura em atraso, dias restantes para virar leitura/bloqueio, botão "Pagar" que abre a `urlPagamento`), tela `/assinatura-suspensa` (parecida com `/teste-encerrado`, fora da moldura, com o link de pagamento e o contato), tratamento do 402 `ASSINATURA_ATRASADA` para POST (mensagem "somente leitura") sem perder o que o usuário digitou. Visual simples; o Design oficial vem depois.

## Tarefa E8: console do dono (CLI)

`escritorio:assinatura` (criar assinatura e fatura inicial, mudar plano, cancelar, estender prazo por cortesia com motivo auditado). Sem tela de painel agora.

## Tarefa E9: revisão e release

Revisão sonnet com mutantes (fronteira de dias, webhook sem assinatura, idempotência, escritório vindo do corpo, cache que estende acesso, escrita liberada em SOMENTE_LEITURA, segredo em log); ensaio de migração; guard de que nenhum arquivo do repositório contém chave de gateway; release só a pedido, com backup `pre-`, backend primeiro, **conta de teste do dono na produção com cobrança de valor baixo** antes de qualquer cliente, e documentar rollback (a migration é aditiva).

## NÃO verificado (ao escrever)

Nada implementado. Nenhum fato do gateway foi conferido (autenticação, webhook, taxas, nota fiscal, PIX recorrente): E3 exige conferir na documentação oficial. Não medi o custo da consulta de situação por requisição.

## Decisões pendentes do dono

1. Gateway (recomendação: Asaas, sandbox primeiro). 2. Preço do Starter Pack e extras. 3. Nota fiscal. 4. Confirmar que "corta leitura" significa cortar a **escrita**. 5. Conta bloqueada pode exportar os próprios dados? 6. Autoatendimento: só depois do piloto.


## Decisão do dono (2026-12-20)
"Corta leitura" significa cortar a **escrita e o salvamento**: na fase de somente leitura a conta continua consultando, mas nada grava. Régua: dias 0–2 aviso; 2–5 somente leitura; 5 ou mais bloqueio.
