# Usuários e acesso

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Detalhe: plano `docs/superpowers/plans/2026-12-11-contas-usuarios-primeiro-acesso.md` e spec `docs/superpowers/specs/2026-12-15-usuarios-e-backlog-design.md` (decisões, matriz, críticas). Matriz aprovada: ADMIN = estrutura e configuração (usuários, criar empresas e editar modelo, configuração e histórico de lembretes, mensageria, `avisar-vencidos`) mais tudo do ANALISTA; ANALISTA = operação do DP (pessoas, admissões, férias, ponto, folha, leitura de empresas, lembretes pessoais).

**Pronto na develop:** fatia 1a (convite por link de 72 h, `POST /publico/convite/aceitar`, `escritorio:criar` sem senha); 1b (Starter Pack PESSOAS+ADMISSAO+FERIAS+PONTO, `--extras FOLHA,DP`, `escritorio:modulo`); 2 (e-mail direto do convite, reenvio limitado a 3 por hora); 3a (`GET/POST /usuarios`, `PATCH /usuarios/:id`, estados PENDENTE/DESATIVADO, último ADMIN protegido); 3b (módulos por usuário: `UsuarioModulo`, ADMIN nunca restrito, `/auth/eu`, início e pendências pelo módulo efetivo); 3c (padrão negar, `@QualquerAutenticado`, matriz de 160 rotas).

**Pronto na develop (2026-12-17):** fatia 4, telas de usuários (`/usuarios`, só ADMIN: listar, novo usuário com módulos, alterar papel e módulos, desativar, reenviar convite) e de aceitar convite (`/convite/:token`, fora da moldura; o token sai da URL e fica só na memória). Só front. Revisão sonnet: 40 mutantes (6 sobreviveram e ganharam teste), 71 testes verdes, `ng build` ok, ESLint e prettier limpos. **NÃO verificado:** telas no navegador; contra o backend real (mensagens 409 e 429); foco e `aria-live` com leitor de tela; outros fusos.

**Aberto:** fatia 5, teste de 14 dias (`testeAte`, não existe no código); reativar usuário desativado (decisão do dono 2026-12-17: fatia futura; emitir convite novo, nunca reaproveitar a senha, auditar); GESTOR (vê a equipe pela cadeia `gestorVinculoId` com Perfil 360, sem salário, banco e saúde) e COLABORADOR (`Usuario.vinculoId` único; portal "Meu RH", rotas `/meu/*`), fase 2; papel "contador externo" (leitura), fase 3.

**Riscos aceitos da 3b:** lembrete aceito de pendência DP é visível a ANALISTA sem DP; PATCH `{modulos}` em alvo ADMIN audita mesmo sem linhas; usos de `estaAtivo` na regra do escritório (painel de pessoas, ponto-leitura FERIAS, bloqueio-saúde DP, conferência, visão da folha) são candidatos a mudar.

**NÃO verificado:** concorrência real entre PATCH de módulos e desligar módulo; envio real de convite pelo Resend.
