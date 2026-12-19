# Cobrança e autoatendimento

Data: 2026-12-19. Estado: **proposta**. Nada foi implementado. Sem migration e sem código.

Frente 7, itens 1 e 2 do plano `docs/superpowers/plans/2026-12-19-prontidao-comercial.md`. Só começa depois do go do piloto.

Objetivo: cobrar e cadastrar empresas sem o dono no meio, com acesso que muda sozinho conforme a situação da conta.

## 1. O que já existe (conferido no código)

| Item | Onde | Observação |
|---|---|---|
| Criação de conta por terminal | `backend/src/ferramentas/criar-escritorio.ts` (uso na linha 56; criação na linha 221) | Cria escritório, usuário ADMIN e convite. Aceita `--extras` e `--teste-dias`. É a única criação de escritório no código |
| Teste de 14 dias | Campo `testeAte` em `backend/prisma/schema.prisma` (linha 22) | Regra pura em `backend/src/teste/teste-encerrado.ts`: encerra exatamente em `testeAte` (linhas 4 e 5) |
| Aviso de teste vencido | `backend/src/ferramentas/testes-vencidos.ts` (linha 28 filtra por `testeAte`; linha 10 limita a 200 por execução) | Só avisa o ADMIN. Não apaga nada. Cron em `ops/jobs/cron-testes-vencidos.sh` |
| Bloqueio com 402 | `backend/src/auth/jwt-auth.guard.ts` (linhas 93 a 103); `backend/src/auth/sessao.service.ts` (linha 104); `backend/src/teste/exigir-teste-ativo.ts` (linha 14) | Código `TESTE_ENCERRADO` em `backend/src/teste/teste-encerrado.exception.ts` (linha 11) |
| Tela de teste encerrado no front | `frontend/src/app/nucleo/http/interceptor-teste-encerrado.ts`; rota `teste-encerrado` em `frontend/src/app/app.routes.ts` (linhas 115 a 121) | Fora da moldura e sem sessão |
| E-mail de teste encerrado | `backend/src/teste/email-teste-encerrado.ts`; envio em `backend/src/teste/enviar-teste-encerrado.ts` | Usa o transporte de e-mail (Resend) |
| Módulos por conta | `backend/src/modulos/modulos.service.ts` (linhas 8 a 27) | PESSOAS, ADMISSAO, FERIAS, PONTO, FOLHA, DP. Starter Pack na criação; extras FOLHA e DP. CLI `escritorio:modulo` |
| Convite de usuário | `backend/src/convite/` | Link de uso único, validade de 72 h, só o hash vai ao banco (migration `20261224100000_convite_usuario`) |
| Papéis | `backend/prisma/schema.prisma` (linhas 11 a 14) | ADMIN e ANALISTA. Restrição por módulo em `backend/src/modulos/modulos-do-usuario.ts` |
| Transporte de e-mail | `backend/src/mensageria/transporte.ts` (linha 22) | Sem `PRAXIS_RH_RESEND_API_KEY`, nada é enviado e a mensagem fica na fila |

## 2. O que falta

Verificado por busca no código (sem resultado relevante em `backend/src` e `frontend/src`, fora os arquivos de teste):

- **Cadastro autoatendido.** Não há rota pública de criação de conta. As rotas de `auth` são login, renovar, sair e sair de todos. `publico` só serve a admissão do candidato.
- **Verificação de e-mail.** Não há campo nem rota.
- **Plano e assinatura.** Não há modelo, campo nem rota com esses nomes.
- **Gateway, cobrança e webhook.** Nenhum código.
- **Nota fiscal.** Nenhum código.
- **Limite de uso por plano.** Não há quota por escritório. Há limite de exportação (`backend/src/exportacao/limite-exportacao.ts`) e tamanho de arquivo de 5 MiB (`backend/src/documentos/tipo-arquivo.ts`, linha 3).
- **Painel interno do dono.** Não existe no repositório. A operação é feita só por CLI (`escritorio:criar`, `escritorio:modulo`, `escritorio:testes-vencidos` e `teste-escritorio` em `backend/package.json`).
- **Cancelamento.** Não há fluxo.
- **Exportação completa dos dados da conta.** Não há. Existe exportação de admissão em CSV e a exportação canônica da folha. Ver `docs/legal/direitos-do-titular.md`, seção 6 (lacunas).
- **Eliminação de dados.** A rotina não existe. Ver `docs/legal/retencao-e-eliminacao.md`, seção 2.

## 3. Gateway de pagamento

Critérios de comparação. Nenhum valor de taxa foi verificado. Todo fato de provedor está marcado para conferência no site do provedor.

| Critério | Asaas | Stripe | Pagar.me | Mercado Pago | Cobrança manual (PIX ou boleto emitido pelo dono) |
|---|---|---|---|---|---|
| PIX recorrente automático | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | não (manual, a cada mês) |
| Boleto recorrente | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | não (manual) |
| Cartão recorrente | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | não |
| Emissão de nota fiscal de serviço | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | não (feita pelo contador) |
| Taxas | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | a conferir no site do provedor e do banco |
| Webhook com validação de assinatura | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | não se aplica |
| Sandbox para teste | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | conferir no site do provedor | não se aplica |
| Esforço de integração | médio | médio | médio | médio | nenhum |
| Risco principal | dependência de um provedor | uso de cartão e de moeda estrangeira a conferir | conferir | conferir | operação manual, sujeita a erro e atraso |

**RECOMENDAÇÃO (não decidida):** começar com **cobrança manual** no piloto, porque não exige integração e permite aprender o processo com 2 ou 3 empresas. Para a escala, testar **Asaas** em sandbox, porque o critério de maior peso (PIX e boleto recorrentes para empresa brasileira, com nota fiscal) é o que mais precisa de confirmação. A escolha depende de conferir cada célula no site do provedor.

DECISAO PENDENTE DO DONO: Qual gateway usar (ou cobrança manual no piloto e gateway depois)? Recomendação: cobrança manual no piloto; Asaas em sandbox como primeiro candidato.

## 4. Modelo de dados proposto (sem migration)

Padrão: igual ao das tabelas existentes (`ConviteUsuario` é o modelo de referência), com `escritorioId`, FK composta com `Usuario` quando houver usuário, e RLS com ENABLE e FORCE.

**Assinatura**
- `id` uuid; `escritorioId` (RLS por escritório).
- `plano` texto, validado contra o catálogo de planos.
- `situacao` texto com CHECK: TESTE, ATIVA, INADIMPLENTE, SUSPENSA, CANCELADA.
- `periodoAte` timestamptz (fim do período pago).
- `gatewayRef` texto, nulo na cobrança manual. Nunca guarda segredo nem dado de cartão.
- `criadaEm`, `atualizadaEm`, `canceladaEm` nulo.

**Fatura**
- `id`; `assinaturaId` e `escritorioId` (FK composta).
- `competencia` date (primeiro dia do mês); `valorCentavos` inteiro positivo.
- `vencimentoEm` date; `situacao` com CHECK: ABERTA, PAGA, VENCIDA, CANCELADA.
- `gatewayRef` nulo na cobrança manual; `pagaEm` nulo; `notaFiscalRef` nulo até a decisão de nota fiscal.
- Índice único em (`assinaturaId`, `competencia`): uma fatura por mês.

**EventoPagamento** (recebe o webhook antes de saber o escritório)
- `id`; `origem` (GATEWAY ou MANUAL); `eventoExternoId` texto **único** (base da idempotência); `tipo` texto.
- `assinaturaId` e `escritorioId` nulos até a identificação.
- `resumo` JSON sem dado pessoal e sem dado de cartão; `corpoHash` para auditoria.
- `recebidoEm`; `processadoEm` nulo.
- Sem RLS por escritório, porque o evento chega antes da identificação. Acesso só pelo processo do webhook e pelo job de reconciliação. **A validar com o revisor de segurança.**

## 5. Estados da assinatura e o que cada um faz no acesso

Regra pura proposta: uma função que recebe a assinatura, o `testeAte` e o instante atual, e devolve LIBERADO, AVISO, SOMENTE_LEITURA ou BLOQUEADO. Fica no domínio, sem banco. O ponto de aplicação é o mesmo de hoje (`jwt-auth.guard.ts` e `sessao.service.ts`).

| Estado | Entra quando | Login e leitura | Escrita | Aviso | Código de erro |
|---|---|---|---|---|---|
| TESTE | `testeAte` no futuro | liberado | liberada | teste acabando (dias restantes) | 402 TESTE_ENCERRADO quando vence (já existe) |
| ATIVA | fatura paga no período | liberado | liberada | nenhum | nenhum |
| INADIMPLENTE | fatura vencida dentro da tolerância | liberado | liberada | aviso no Início e e-mail | nenhum |
| SUSPENSA | passou a tolerância | liberado (login, leitura e exportação) | bloqueada | aviso | 402 ASSINATURA_SUSPENSA (código novo) |
| CANCELADA | fim do período após cancelamento | bloqueado após a data de corte | bloqueada | e-mail de encerramento | 402 ASSINATURA_CANCELADA (código novo) |

Reaproveita o 402 que já existe. O código novo deixa o front mostrar a tela certa.

DECISAO PENDENTE DO DONO: Quantos dias de tolerância antes de suspender (recomendação: 10 dias, a confirmar), e o que a conta suspensa pode fazer (recomendação: entrar e exportar, sem escrever)?

## 6. Webhook idempotente com validação

1. Rota pública `POST /pagamentos/webhook/:gateway`, sem JWT. Entra no rate limit por IP (padrão de `backend/src/limite-tentativas/`).
2. Valida a assinatura do provedor em tempo constante, sobre o corpo original. O método de cada gateway deve ser conferido no site do provedor.
3. Grava o `EventoPagamento` em transação curta. O `eventoExternoId` único faz a idempotência: evento repetido responde 200 e não gera efeito de novo.
4. Só responde 200 depois de gravar. Erro responde 5xx, para o gateway reenviar.
5. Antes de mudar o estado da fatura, consulta o gateway pela API pelo identificador do objeto. O corpo do evento não é a fonte do estado.
6. Chamada de rede fica fora de transação (regra do projeto, `backend/src/prisma/tenant-prisma.service.ts` e comentário em `backend/src/mensageria/mensagens.service.ts`).
7. Resultado de cada gravação: **persistiu**, **não persistiu comprovadamente** ou **resultado desconhecido**. No último caso, não repete a escrita: orienta a conferir no painel do gateway.

## 7. Reconciliação

- Job diário, por linha de comando, no mesmo padrão de `ops/jobs/cron-testes-vencidos.sh`: com trava (flock), limite por execução e saída só com contagens.
- Compara as faturas ABERTA e VENCIDA com a API do gateway, em lotes. Corrige a divergência pelo mesmo caminho do webhook.
- Relatório com contagens, sem dado pessoal. Divergência acima de zero dispara alerta por `ops/monitor/alertar.sh`.

## 8. E-mails de cobrança

Origens novas para `OrigemMensageria` (em `backend/src/mensageria/mensagens.service.ts`, linhas 12 a 18): fatura gerada, lembrete antes do vencimento, fatura vencida, conta suspensa, conta cancelada.

Bloqueio: a fila de e-mail só é drenada quando o ADMIN chama `POST /mensagens/reenviar` (`backend/src/mensageria/mensagens.controller.ts`, linha 24). Não há agendamento no código. Cobrança automática depende do job de drenagem (ver o arquivo de limites, item 3).

## 9. Nota fiscal

DECISAO PENDENTE DO DONO: Quem emite a nota fiscal de serviço de cada mensalidade, e como? Opções: (a) emissão pelo gateway, se ele cobrir o município da empresa; (b) emissão manual pelo contador, fatura a fatura; (c) emissor próprio, integrado ao sistema.

**Recomendação:** (b) no piloto, porque não exige integração. Depois, (a) se o gateway cobrir o município.

NAO verificado: obrigação de emissão, município de incidência, alíquota e regime. Confirmar com o contador.

## 10. Limites de uso por plano

Candidatos a limite: empresas clientes, pessoas ativas, usuários, armazenamento de documentos (hoje sem quota total por escritório) e exportações (já existe `LimiteExportacao`).

**Recomendação:** começar com três limites (empresas clientes, pessoas ativas e usuários) e medir antes de fixar valores. Documento e exportação ficam fora da primeira versão.

DECISAO PENDENTE DO DONO: Quais limites e quais valores por plano? Não há número neste documento.

## 11. Preço e planos

DECISAO PENDENTE DO DONO: Qual o preço do Starter Pack e dos extras (Folha e DP)? Há preço de piloto? Ver `docs/piloto/condicoes-do-piloto.md`. Nenhum valor foi inventado aqui.

## 12. Painel interno do dono

Hoje a operação é só por CLI. Proposta: tela interna, fora da moldura do cliente, acessível só a um papel de operador. Lista contas com situação, teste, módulos e faturas. Ações: estender teste, ligar e desligar módulo, suspender e reativar. Cada ação grava auditoria.

Risco: privilégio alto. Exige revisor de segurança.

**Recomendação:** manter a CLI até ter 3 clientes pagantes. Depois, a tela.

## 13. Cancelamento, exportação e eliminação

- **Cancelamento:** o ADMIN pede pelo app. A conta fica CANCELADA no fim do período pago.
- **Exportação completa:** o titular e a empresa precisam dela (`docs/legal/direitos-do-titular.md`, seção 4). Proposta: rota do ADMIN que gera JSON e CSV de forma assíncrona, com link de download de vida curta. A exportação precisa decifrar os campos cifrados, então exige cuidado de segurança e revisão.
- **Eliminação após o cancelamento:** prazo proposto de 30 dias, conforme `docs/legal/retencao-e-eliminacao.md` (seção 1). A rotina não existe.

DECISAO PENDENTE DO DONO: Há reembolso proporcional no cancelamento? Qual o prazo de guarda após o cancelamento (recomendação: 30 dias, a validar com o advogado)?

## 14. Autoatendimento (cadastro sem o dono)

Fluxo proposto:
1. Formulário público: nome da empresa, documento da empresa (validar com `backend/src/comum/documentos-br.ts`), nome e e-mail do administrador, senha (regra de `backend/src/auth/politica-senha.ts`).
2. Verificação de e-mail por link de uso único, no padrão do convite.
3. Cria o escritório com `testeAte` de 14 dias e o usuário ADMIN. Sem convite, porque quem cadastra já é o administrador.
4. E-mail de boas-vindas e início do tutorial.

Abuso: limite por IP e por e-mail (padrão de `backend/src/limite-tentativas/`), bloqueio de domínio descartável e, se preciso, verificação anti-robô. Os três são decisões de produto e de segurança.

DECISAO PENDENTE DO DONO: O autoatendimento entra agora ou só depois do go do piloto? Recomendação: **depois do go**. No piloto, a conta é criada pelo CLI (`escritorio:criar`).

DECISAO PENDENTE DO DONO: Verificação de e-mail por link (recomendação) ou por código de seis dígitos?

## 15. Fatiamento em entregas

| Entrega | Conteúdo | Critério de pronto | Teste |
|---|---|---|---|
| E1 | Regra pura de situação de acesso (seção 5) | Todos os estados e fronteiras cobertos | Unitário da regra |
| E2 | Modelo, migration e RLS (seção 4) | Migration aplica em Postgres descartável com uma linha em cada tabela | Teste de RLS no padrão existente |
| E3 | Adaptador de gateway atrás de uma porta, em sandbox (só uma camada fala com o gateway) | Cria cliente e cobrança no sandbox | Espião no método privado de request |
| E4 | Webhook idempotente (seção 6) | Mesmo evento duas vezes gera um efeito só; assinatura inválida responde 401 | Integração com o banco descartável |
| E5 | Reconciliação e alerta (seção 7) | Divergência simulada é corrigida; relatório sem dado pessoal | Integração |
| E6 | E-mails de cobrança (seção 8) com drenagem agendada | E-mail sai sem clique do ADMIN | Integração e teste de fila |
| E7 | Estados SUSPENSA e CANCELADA no acesso e tela no front | Conta suspensa entra e não escreve | E2E Playwright do fluxo suspenso |
| E8 | Autoatendimento (seção 14) | Conta criada sem o dono e com e-mail verificado | E2E de cadastro e de abuso |
| E9 | Painel interno (seção 12) | Ações geram auditoria | Teste de permissão e revisão de segurança |
| E10 | Exportação, cancelamento e eliminação (seção 13) | Exportação completa; eliminação após o prazo | Integração e revisão do advogado |

E1 pode começar antes do gateway. E2 a E7 só depois do go do piloto.

## 16. Resumo das decisões pendentes do dono

1. DECISAO PENDENTE DO DONO: Preço e estrutura de planos (seção 11).
2. DECISAO PENDENTE DO DONO: Qual gateway, ou cobrança manual no piloto (seção 3).
3. DECISAO PENDENTE DO DONO: Quem emite a nota fiscal (seção 9).
4. DECISAO PENDENTE DO DONO: Autoatendimento agora ou depois do go (seção 14).
5. DECISAO PENDENTE DO DONO: Tolerância de inadimplência e o que a conta suspensa pode fazer (seção 5).
6. DECISAO PENDENTE DO DONO: Reembolso e prazo de guarda após o cancelamento (seção 13).
7. DECISAO PENDENTE DO DONO: Limites e valores por plano (seção 10).
8. DECISAO PENDENTE DO DONO: Verificação de e-mail por link ou código (seção 14).
9. DECISAO PENDENTE DO DONO: Até quando a operação fica só na CLI (seção 12).

## NAO verificado

- Taxas, prazos, funções e limites de cada gateway. Estão marcados para conferir no site do provedor.
- Obrigação e município da nota fiscal de serviço de software.
- Vigência e limites legais de retenção de dados. Confirmar com o advogado.
- Nenhum teste foi rodado, porque este documento não altera código.
