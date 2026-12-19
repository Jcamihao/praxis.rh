# Plano: contas, usuários e primeiro acesso (2026-12-11)

Decisões do dono (2026-12-11): venda primeiro (landing, demonstração, contrato); a praxis abre a conta; sem cadastro público nem cobrança automática por enquanto. **Starter Pack** = PESSOAS + ADMISSAO + FERIAS + PONTO, sempre juntos. **Extras** (FOLHA, DP) são assinaturas separadas e só ligam com o Starter Pack ativo. Primeiro acesso: **convite por link de uso único** (revisado pelo dono em 2026-12-15; antes era senha descartável com confirmação por e-mail). Detalhes de venda em memória do projeto (praxis-rh-pacotes-e-venda).

## Estado atual (lido no código em 2026-12-11)
- `backend/src/modulos/modulos.service.ts`: lista fechada de módulos, dependência de PESSOAS, trava por escritório, auditoria. A conta nasce só com PESSOAS e ADMISSAO (`MODULOS_NA_CRIACAO`).
- `backend/src/ferramentas/criar-escritorio.ts`: cria escritório, ADMIN, módulos e auditoria numa transação, como dono do banco. A senha vem de `PRAXIS_RH_ADMIN_SENHA`.
- Não existem: troca de senha, rotas de usuário, tela de usuários, operador da praxis acima das empresas. E-mail do usuário é único no sistema todo.
- Mensageria (`backend/src/mensageria`): fila cifrada `MensagemEmail` e transporte Resend; toda mensagem exige empresa e usa o tenant. Sem chave, a mensagem fica em FILA.

## Etapas (uma branch por etapa; revisor obrigatório nas 2 e 3)
1. **Conta pelo terminal.** `escritorio:criar` liga o Starter Pack, aceita `--extras FOLHA,DP`, gera o convite do primeiro ADMIN: link de uso único (mostrado uma vez no terminal, só o hash fica no banco) para ele definir a senha, no lugar de senha descartável. Novo comando para ligar e desligar módulo de conta existente via `ModulosService`. Sem console web nesta fase: um login acima das empresas é superfície nova e fica para depois.
2. **E-mail do sistema e convite (segurança).** O usuário nasce sem senha utilizável e com convite pendente (validade do convite a definir; sugestão 72 h). O sistema envia e-mail com link de uso único; o link abre página pública para definir a senha pela política existente; ao concluir, derruba sessões antigas, ativa o usuário e audita. Reenvio com limite de tentativas, pelo ADMIN e pelo terminal. O token guarda só o hash (SHA-256) e nunca entra na fila cifrada: o link é montado na hora do envio. Resposta nunca revela se um e-mail existe. Pré-requisito: caminho de envio próprio do sistema (hoje a mensagem exige empresa e usuário). O mesmo mecanismo serve ao "esqueci minha senha". Sem senha descartável e sem sessão bloqueada de primeiro login: o ADMIN nunca conhece credencial. **Fluxo revisado em 2026-12-15 (dono).**
3. **Usuários pelo ADMIN (segurança).** Listar, convidar (e-mail, papel, módulos; mesmo fluxo da etapa 2), reenviar convite, desativar, trocar papel. Nunca desativar nem rebaixar o último ADMIN; ninguém altera o próprio papel; e-mail único; desativar derruba as sessões; tudo auditado; identidade sempre do token. Junto desta etapa entram **módulos por usuário** e **padrão negar** (rota sem `@Papeis` = nega), conforme `specs/2026-12-15-usuarios-e-backlog-design.md` (seções 1, 12 e 13).
4. **Telas.** Usuários em Configurações; página de aceitar convite e definir a senha.

5. **Teste de 14 dias (decisão do dono, 2026-12-11).** O Essencial é grátis por 14 dias na demonstração; só o Essencial entra no teste, Folha e DP não. Cada empresa ganha uma data de fim de teste (`testeAte`), gravada na abertura da conta (a contagem começa na abertura, não no primeiro login) e o comando `escritorio:criar` a define. Ao vencer: acesso bloqueado por completo (login e API respondem "teste encerrado"), dados guardados por 30 dias para dar tempo de assinar; assinar significa o operador estender ou limpar `testeAte` pelo terminal. Uma tarefa diária (cron externo chamando rota protegida, no padrão do `avisar-vencidos`, ou agendador do Nest) detecta os testes vencidos e envia ao ADMIN o e-mail da pesquisa, com link para formulário externo simples, e o aviso de que para continuar é preciso assinar. O envio usa o caminho próprio de e-mail do sistema da etapa 2, sem sessão, com dedupe por empresa para não repetir. Com revisor (acesso, sessão e e-mail). Pré-requisito da etapa 2. Fica aberto o texto da landing sobre "14 dias grátis", que só muda com a palavra do dono.

## Depois (fora deste plano)
Console web da praxis, cadastro público e plano grátis, cobrança automática por módulo, notificações.

## Pré-requisito de produção (feito pelo dono, sem passar segredo pelo chat)
`.env.production` da VPS com `PRAXIS_RH_RESEND_API_KEY`, `PRAXIS_RH_MENSAGERIA_DE` (remetente verificado) e `PRAXIS_RH_URL_APP=https://rh.praxishq.com.br`; domínio verificado no Resend (SPF e DKIM). Teste com `POST /mensagens/teste`.

## Não verificado
Configuração real de e-mail na VPS; comportamento do Resend com o domínio; nada foi implementado.

## Decisões abertas do dono
Nenhuma neste plano. Console web, convite por link e notificações ficam para depois.
