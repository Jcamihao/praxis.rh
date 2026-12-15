# Usuários, papéis e acesso

Detalhe: plano aprovado `docs/superpowers/plans/2026-12-11-contas-usuarios-primeiro-acesso.md` e spec `docs/superpowers/specs/2026-12-15-usuarios-e-backlog-design.md` (decisões, matriz, críticas aceitas).

## Estado
Existem só ADMIN e ANALISTA. Não há rota de usuário (só o CLI `criar-escritorio`), reset de senha nem ligação usuário-vínculo. **Nada implementado.**

## Aberto (ordem sugerida; item de segurança, sempre com revisor)
1. Conta pelo terminal e teste de 14 dias (plano de 11/12, etapas 1 e 5).
2. **Convite por link de uso único** (decisão de 2026-12-15, substitui a senha descartável do plano de 11/12; ajustar as etapas 2 e 3 desse plano).
3. Usuários pelo ADMIN: listar, criar, desativar, trocar papel; nunca desativar ou rebaixar o último ADMIN; auditoria; identidade sempre do token.
4. **Módulos por usuário** (`UsuarioModulo`) e **padrão negar** (rota sem `@Papeis` = nega).
5. Telas de usuários e de confirmação.
6. **GESTOR** (vê a equipe completa pela cadeia `gestorVinculoId`, com Perfil 360, sem salário, banco e saúde) e **COLABORADOR** (`Usuario.vinculoId` único; portal "Meu RH", rotas `/meu/*`) na fase 2.

## Matriz ADMIN x ANALISTA (aprovada)
ADMIN = estrutura e configuração (usuários, criar empresas e editar modelo, configuração e histórico de lembretes, mensageria, `avisar-vencidos`). ANALISTA = operação do DP (pessoas, admissões, férias, ponto, folha, leitura de empresas). Ver a tabela completa na spec.
