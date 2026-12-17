# Usuários, papéis e acesso

Detalhe: plano aprovado `docs/superpowers/plans/2026-12-11-contas-usuarios-primeiro-acesso.md` e spec `docs/superpowers/specs/2026-12-15-usuarios-e-backlog-design.md` (decisões, matriz, críticas aceitas).

## Estado
Existem só ADMIN e ANALISTA. Não há rota de usuário pelo ADMIN, reset de senha nem ligação usuário-vínculo. **Pronto na develop (local, sem push):** fatia 1a (convite por link de 72 h, `POST /publico/convite/aceitar`, `escritorio:criar` sem senha) e fatia 1b (Starter Pack = PESSOAS+ADMISSAO+FERIAS+PONTO na criação, `--extras FOLHA,DP`, comando `escritorio:modulo` para ligar e desligar módulo). e fatia 2 (e-mail direto do convite, `POST /convites/:usuarioId/reenviar`, `escritorio:criar --enviar`, `escritorio:convite`). Fatia 3c pronta (padrão negar, `@QualquerAutenticado`, matriz de 160 rotas testada). Fatia 3a pronta (`GET/POST /usuarios`, `PATCH /usuarios/:id`, estados PENDENTE/DESATIVADO, último ADMIN protegido). Fatia 3b pronta (módulos por usuário: `UsuarioModulo`, ADMIN nunca restrito, guard/`/auth/eu`/início e pendências pelo módulo efetivo). Falta: telas e teste de 14 dias.

## Aberto (ordem sugerida; item de segurança, sempre com revisor)
1. ~~Conta pelo terminal~~ (pronto, fatias 1a e 1b); falta o **teste de 14 dias** (etapa 5 do plano de 11/12).
2. ~~Convite por link de uso único~~: pronto o convite e o aceite; e-mail do convite e reenvio prontos (fatia 2, limite de 3 por hora por usuário).
3. Usuários pelo ADMIN: listar, criar, desativar, trocar papel; nunca desativar ou rebaixar o último ADMIN; auditoria; identidade sempre do token.
4. **Módulos por usuário** (`UsuarioModulo`) e **padrão negar** (rota sem `@Papeis` = nega).
5. Telas de usuários e de confirmação.
5b. **Reativar usuário desativado** (decisão do dono, 2026-12-17: entra numa fatia futura): hoje o e-mail é único no sistema e o desativado não volta; reativar deve emitir convite novo (nova senha), não reaproveitar a senha antiga, e auditar.
5c. Dividir a fatia 3 em 3a (usuários pelo ADMIN e estados pendente/desativado), 3b (módulos por usuário) e 3c (padrão negar e matriz de rotas).
6. **GESTOR** (vê a equipe completa pela cadeia `gestorVinculoId`, com Perfil 360, sem salário, banco e saúde) e **COLABORADOR** (`Usuario.vinculoId` único; portal "Meu RH", rotas `/meu/*`) na fase 2.

## Matriz ADMIN x ANALISTA (aprovada)
ADMIN = estrutura e configuração (usuários, criar empresas e editar modelo, configuração e histórico de lembretes, mensageria, `avisar-vencidos`). ANALISTA = operação do DP (pessoas, admissões, férias, ponto, folha, leitura de empresas). Ver a tabela completa na spec.
