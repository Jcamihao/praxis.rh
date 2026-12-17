# Contrato fatia 1a: convite de usuário (link de uso único) e conta pelo terminal

Branch: feat/convite-usuario (worktree /home/caminhao/coding/praxis-wt-conectores), base develop 7b8c38d. Decisão do dono (2026-12-16): convite vale **72 horas**. Itens de segurança: revisor sonnet obrigatório.
Regras gerais: Clean Architecture, Clean Code e SOLID. Mensagens de erro fixas, sem ecoar valor. PT sem acento em mensagens de erro (padrão do projeto). Não renomear internos (Escritorio/escritorioId). Identidade sempre do token/linha, nunca do corpo. Plano: docs/superpowers/plans/2026-12-11-contas-usuarios-primeiro-acesso.md (etapas 1 e 2) e spec 2026-12-15-usuarios-e-backlog-design.md (seção 1).
Máquina leve: prefixo `nice -n 19 ionice -c3 taskset -c 0,1`, NODE_OPTIONS=--max-old-space-size=1024, jest --runInBand, um arquivo por vez, sleep 3 entre, build/lint/teste nunca juntos. Testes: UM fuso só (padrão da máquina), só dos arquivos criados ou alterados. Postgres descartável (docker run --rm, --memory 384m --cpus 0.5, porta livre conferida com ss -ltn, initdb de docker/initdb); nunca tocar contêineres ou portas de outros projetos. Não commitar, não mergear, não pushar, não editar HANDOFF.

## Escopo desta fatia (só backend)
1. Tabela `ConviteUsuario` e migration.
2. `ConviteService`: emitir e aceitar.
3. `POST /publico/convite/aceitar`.
4. Terminal: `escritorio:criar` passa a gerar o convite do primeiro ADMIN (sem senha em variável de ambiente).
Fora desta fatia: e-mail e reenvio (fatia 2), rotas de usuário e módulos por usuário (fatia 3), telas (fatia 4), Starter Pack e comando de módulo (fatia 1b), teste de 14 dias (fatia 5).

## Modelo (migration 20261224100000_convite_usuario, maior que a última 20261223100000)
`ConviteUsuario`: id uuid PK; escritorioId; usuarioId; FK composta (usuarioId, escritorioId) -> Usuario(id, escritorioId) RESTRICT/CASCADE como em Sessao; hashToken TEXT UNIQUE (SHA-256 hex do token); expiraEm timestamp; usadoEm NULL; revogadoEm NULL; criadoEm default now(); unique (id, escritorioId); índice (usuarioId).
- REVOKE ALL do praxis_rh_app; GRANT SELECT, INSERT; GRANT UPDATE ("usadoEm","revogadoEm"). Sem DELETE.
- RLS ENABLE + FORCE; policy tenant_isolation igual à de LinkCandidato; policy `convite_por_hash` FOR SELECT USING ("hashToken" = NULLIF(current_setting('app.convite_hash', true), '')) (mesmo padrão de link_por_hash, migration 20261201130000).
- Usuário pendente = `Usuario.ativo=false` com `senhaHash` de um bcrypt de 32 bytes aleatórios (CUSTO_BCRYPT), nunca revelado. Não mude o schema de Usuario. O login já recusa ativo=false com o erro único de credencial (auth.service.ts).
- Adicionar 'ConviteUsuario' em RECURSOS e as ações novas `EMITIU_CONVITE` e `ACEITOU_CONVITE` em ACOES (auditoria.service.ts e seu spec). A auditoria nunca grava token, hash nem senha.
- Limpar a tabela em test/acesso-owner.ts (apagarEscritorios) antes de Usuario.

## Token
Reusar `gerarToken()` e `hashDoToken()` de src/links/link-candidato.service.ts (32 bytes, base64url, SHA-256 hex). Só o hash vai ao banco. O token cru existe só na resposta do emitir e nunca em log, auditoria ou erro. Constante `VALIDADE_CONVITE_HORAS = 72`.

## ConviteService (src/convite/convite.service.ts, módulo src/convite/convite.module.ts)
- `emitir(tx, { escritorioId, usuarioId }): Promise<{ token: string; expiraEm: Date }>`: dentro do tx recebido; revoga (revogadoEm=agora) os convites pendentes do usuário (usadoEm e revogadoEm nulos); grava o novo com expiraEm = agora + 72 h (usar o RELOGIO injetável do projeto, não new Date direto); audita EMITIU_CONVITE sobre ConviteUsuario; devolve o token cru. Exige Usuario com ativo=false do mesmo escritório, senão lança erro de uso.
- `aceitar(tokenCru: unknown, senha: unknown, ip: string): Promise<void>`: transação pública pelo padrão de `TenantPrismaService` usado no link (set_config 'app.convite_hash' com o hash; depois assumir o escritório lido da linha para escrever; ver tenant-prisma.service.ts linhas 85-120). Passos: validar tipo e tamanho do token e da senha (strings; token 20 a 128 chars; senha 1 a 72 bytes como no login); achar o convite pelo hash; travar a linha com SELECT ... FOR NO KEY UPDATE; recusar se não existe, usadoEm, revogadoEm ou expiraEm <= agora; achar o Usuario; validar a senha com validarSenha(senha, { email, nome }) (política existente) ANTES de consumir o convite (senha fraca = 422 e o convite continua válido); bcrypt.hash com CUSTO_BCRYPT; atualizar Usuario (senhaHash, ativo=true); marcar usadoEm; revogar todas as Sessao do usuário (revogadaEm) mesmo que não existam; auditar ACEITOU_CONVITE (Usuario, id). Tudo na mesma transação.
- Erro único para todo convite inválido (inexistente, usado, revogado, expirado, usuário já ativo): `BadRequestException('convite invalido ou expirado')`. Nunca diga qual. Senha fraca: a exceção que validarSenha já lança (422).
- Limite por IP: usar o mesmo mecanismo do GET /publico/admissao (LimiteTentativasService e LimiteExcedidoFilter; veja admissao-publica.service.ts `ler(token, ip)`): falha de token registra tentativa; passou do máximo = 429 como já existe. Não crie mecanismo novo.

## Rota pública
`POST /publico/convite/aceitar` em src/convite/convite-publico.controller.ts: @Publica() @SemCsrf() @UseFilters(LimiteExcedidoFilter); corpo `AceitarConviteDto { token: string; senha: string }` (class-validator, whitelist e forbidNonWhitelisted como o resto); resposta 204 sem corpo; ip por `ipDaRequisicao(req)`. Sem auto-login: a pessoa entra depois pelo login normal. Cache-Control no-store.

## Terminal (src/ferramentas/criar-escritorio.ts)
- Nova função `criarEscritorioComConvite(entrada: { nome; email; nomeAdmin }, prisma): Promise<{ escritorioId; usuarioId; token; expiraEm }>`, uma transação: escritório, Usuario ADMIN pendente (ativo=false, senhaHash aleatório), MODULOS_NA_CRIACAO, auditoria CRIOU Escritorio, e emitir do convite pelo mesmo ConviteService/regra (sem Nest: extraia a parte pura de gravação do convite em função que o service e o terminal compartilham, ex.: `gravarConvite(tx, ...)` em src/convite/grava-convite.ts).
- `executar` deixa de ler PRAXIS_RH_ADMIN_SENHA; lê só os 3 argumentos e DATABASE_URL_OWNER. Saída: `escritorioId=... usuarioId=...` e uma linha `convite=<URL>` onde URL = `${PRAXIS_RH_URL_APP}/convite/<token>` quando a variável existe, senão só o caminho `/convite/<token>`; mais `expira em <ISO>`. O token aparece só nessa saída, uma vez.
- Manter `criarEscritorio` (com senha) como está: é usado por ~10 specs e2e como helper de teste. Não o apague nem mude a assinatura. Acrescente comentário: uso só de teste e seed.
- Atualizar o texto USO e o package.json só se o script citar a variável de senha.

## Testes obrigatórios
1. Unit de ConviteService com mocks: emitir grava só o hash (nunca o token), expiraEm = agora+72h, revoga pendentes anteriores, audita sem token; aceitar rejeita expirado, usado, revogado e inexistente com a MESMA mensagem; senha fraca não consome; sucesso ativa, troca hash, marca usadoEm, revoga sessões.
2. Unit do terminal: sem PRAXIS_RH_ADMIN_SENHA funciona; saída contém convite e não contém senha; erro de uso sem valores.
3. e2e (test/convite-usuario.e2e-spec.ts, banco real): fluxo completo (criarEscritorioComConvite -> login recusado -> aceitar 204 -> login ok com a senha nova); 72 h (relógio injetado: 71h59 ok, 72h01 inválido); uso único (segundo POST = 400); senha fraca 422 e convite ainda vale; reemitir invalida o anterior; sessões antigas revogadas após aceitar; o banco não contém o token em claro (SELECT cru em ConviteUsuario e Auditoria); RLS: sem app.convite_hash e sem tenant não lê convite; convite de outro escritório não é lido com o tenant errado; duas aceitações simultâneas: uma 204 e outra 400, uma só linha de efeito; auditoria sem token; rate limit por IP devolve 429 depois do máximo; usuário ativo não aceita convite.
4. Rodar vizinhos: auth.service.spec, politica-senha.spec, criar-escritorio.spec, auditoria.service.spec, links/*, e e2e auth e publico (um arquivo por vez).
5. tsc --noEmit -p tsconfig.build.json, eslint e prettier nos arquivos tocados (um por vez).

## Não fazer
E-mail, reenvio, rota de usuário, mudança de papel, módulos por usuário, front, flag de produção, mexer em Folha ou DP. Se encontrar algo fora do contrato, pare e relate.
