# praxis.rh: handoff (passagem de bastão, estado em 2026-12-01, fim da tarde)

Este documento é para quem continuar o projeto sem ter visto a conversa. Leia inteiro antes de mexer.

## Ponto de retomada imediato

1. A branch de trabalho é `feat/r1-fluxo` (base `develop`). As Tasks 1 a 6 do plano do R1 estão **commitadas** (último commit `92ddf21`).
2. A **Task 7 está pela metade e NÃO commitada**, no working tree: (A) refatoração SOLID que extrai `ConferenciaService` de `AdmissoesService` (arquivos `backend/src/admissoes/conferencia.service.ts` e `.spec.ts`, mais mudanças em `admissoes.controller.ts`, `admissoes.module.ts`, `admissoes.service.ts` e `admissoes.service.spec.ts`) e (B) o teste `backend/test/fluxo-r1.e2e-spec.ts`, que acabou de ser iniciado. O dev (haiku) foi interrompido pelo dono e pode ter deixado a parte A incompleta. **Antes de continuar:** conferir `git status`, rodar build, lint e os testes de `src/admissoes`, e checar que nenhum `it` se perdeu na extração (os testes de conferência saíram de `admissoes.service.spec.ts` e devem estar em `conferencia.service.spec.ts`: conte com `git show HEAD:backend/src/admissoes/admissoes.service.spec.ts | grep -c "  it("` contra a soma dos dois arquivos). Se a extração estiver quebrada ou duvidosa, `git diff` mostra o que mudou e `git stash` guarda o trabalho.
3. Depois: terminar a Task 7 (fluxo completo, mutantes, `curl`, `docs/MUTANTES-R1.md`, este handoff) e **perguntar ao dono** se aprova o merge de `feat/r1-fluxo` na `develop`. Sem aprovação explícita, sem merge.
4. O dono fará as telas no Claude Design a partir de `docs/CONTRATO-R1.md` e `docs/TELAS-R1.md`. Esses dois arquivos já estão prontos.

## 1. Projeto

`praxis.rh` é admissão digital para escritórios de contabilidade, com módulos acopláveis (exemplos do dono: Pessoas, Admissão, Férias). O cliente que paga é o escritório; o usuário é o analista de DP dele; a empresa-cliente e o candidato recebem links. Dono: João Marcos (Praxis). Princípio que mais pesa: segurança verificável e simplicidade, com um trabalho por módulo.

## 2. Repositório

- Caminho local: `/home/caminhao/coding/praxis.rh`. Remoto: `git@github.com:Jcamihao/praxis.rh.git`. O remoto tem só `feature/r0-base` (conferido com `git ls-remote` em 2026-12-01). **Nada do R0 mergeado nem do R1 foi enviado ao remoto.**
- Convenção de commit: Conventional Commits em português, caminhos explícitos, linha de coautoria. Esta máquina não tem identidade git global: os commits usaram `git -c user.name=... -c user.email=...` com a autoria dos commits anteriores do repo.
- **Branch de trabalho:** `feat/r1-fluxo`. Tipo: feat. Base: `develop` (que já contém o R0, merge `531fe58`). Remoto: não enviada. `develop` só existe local.
- `feature/r0-base` já está mergeada na `develop` e continua local e no remoto (não foi apagada: não houve PR e a regra do dono proíbe apagar remota sem pedido).
- Arquivos não versionados de propósito: `CLAUDE.md`, `.claude/` e `graphify-out/` (gerados pelo graphify). Decisão pendente do dono: versionar ou não o `graphify-out/`.
- Commits do R1 (todos em `feat/r1-fluxo`): design `9eeb1d0`, plano `4762240`, contrato e telas `64b033f`; Task 2 `8d8d7f3` e `f66a795`; fix de timeout `9252950`; Task 3 `f07e91e` e `fc93672`; Task 4 `5b9728a`, `c492873` e `6f83725`; Task 5 `2ab579e`, `118b9e9` e `564d43c`; Task 6 `53e5656`, `21e47a5` e `92ddf21`.

## 3. Stack

Backend NestJS 11, Prisma 6.19, Postgres 16, Jest 30, bcrypt 6, Node 24 (v24.22.3 nesta máquina). Frontend: não existe no repositório; o dono faz as telas no Claude Design (Angular 20 standalone com Signals era o plano da spec). Código de segurança foi adaptado do `praxis.psi` (cifra, RLS, auditoria, sessão), com autorização do dono, sem importar o psi.

## 4. Como rodar

Detalhes em `backend/README.md`. Resumo:

- **Esta máquina cai com carga (WSL, tela azul).** Regra do dono em `~/.agent-rules.md`: prefixo `nice -n 19 ionice -c3 taskset -c 0,1`; jest só com `--runInBand` e **um arquivo por vez**, `sleep 3` entre arquivos; lotes de no máximo 4 arquivos; `NODE_OPTIONS=--max-old-space-size=1024`; build, lint e testes nunca juntos; contêiner com `--memory 384m --cpus 0.5`; antes de cada lote conferir `free -m` e `uptime` (disponível abaixo de 2 GB ou load acima de 3: esperar). Nunca a suíte inteira de uma vez.
- Banco de teste descartável: `docker run -d --rm --name <nome> --memory 384m --cpus 0.5 -e POSTGRES_PASSWORD=postgres-dev -p 127.0.0.1:5437:5432 -v $PWD/docker/initdb:/docker-entrypoint-initdb.d:ro postgres:16-alpine`; esperar `pg_isready` e mais 5 s; `npx prisma migrate deploy` em `backend/`. Conferir com `ss -ltn` que a 5437 está livre. A 5432 desta máquina é do projeto agilis: não tocar (nem `agilis-*`, nem `trash-detection-*`). Docker Desktop precisa estar ligado.
- Variáveis (só nomes): `DATABASE_URL` (papel `praxis_rh_app`), `DATABASE_URL_OWNER` (papel `praxis_rh_owner`), `PRAXIS_RH_MASTER_KEY`, `PRAXIS_RH_JWT_SECRET`, `PRAXIS_RH_ORIGENS` (obrigatória para o app subir), `PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE` (só nos testes), `PRAXIS_RH_ADMIN_SENHA` (só para o comando de criar escritório). Sem arquivo `.env`: exportar no shell; segredos de teste gerados na hora.
- Gates (em `backend/`): `npm run build`, `npm run lint`, `npm run format:check`, jest unitário por pasta de `src/`, e2e por arquivo (`npx jest --config test/jest-e2e.json --runInBand test/<arquivo>.e2e-spec.ts`; os arquivos serial estão em `test/jest-e2e-serial.json`), `npm run scan:segredos`.
- Criar escritório e primeiro admin: `PRAXIS_RH_ADMIN_SENHA=... npm run escritorio:criar -- --nome "..." --email "..." --nome-admin "..."` (precisa de `npm run build`). Imprime só ids. Não existe cadastro público de escritório (decisão do dono).
- **Números verdes mais recentes (2026-12-01):**
  - Task 5, conferidos pelo agente principal (sonnet 5.5) com a suíte inteira: unitários 36 suítes e 404 testes; e2e 13 suítes e 214 testes; seriais 9 suítes e 119 testes; `curl` real do fluxo público ok.
  - Task 6: o dev reportou 422 unitários, 233 e2e e 119 seriais; o revisor sonnet rodou tudo em lotes e achou tudo verde; o agente principal repetiu em lotes: `src/admissoes` 57, `publico` 12, `links` 7, `auditoria` 6, e2e `conferencia` 20, `publico` 35, `admissoes` 18, scan ok. **Não há uma rodada completa da suíte depois da Task 6 feita por mim**, por causa da regra de carga.
  - Task 7 (parte A e B): **sem números**, trabalho incompleto.
- Armadilhas: `jest --maxWorkers` junto de `--runInBand` dá erro no jest 30; o `npm` avisa que os scripts de instalação de `bcrypt` e `prisma` não foram aprovados, mas build e testes passam; `POST /auth/renovar` não exige CSRF (só Origin permitida); rotas `/publico/*` são isentas de CSRF por `@SemCsrf()` (decisão registrada no contrato).

## 5. Planos

- Spec: `docs/SPEC.md` (aprovada em 2026-11-16). R0 marcado como feito.
- Design do R1: `docs/superpowers/specs/2026-12-01-r1-fluxo-design.md`. Plano do R1: `docs/superpowers/plans/2026-12-01-r1-fluxo.md` (7 tasks; 1 a 6 feitas, 7 em andamento).
- **Contrato da API do R1:** `docs/CONTRATO-R1.md` (rotas, corpos, erros, DTOs; a seção 10 registra as 14 decisões sobre lacunas do plano). **Briefing das telas:** `docs/TELAS-R1.md`.
- Mutantes: `docs/MUTANTES-R0.md` (feito). `docs/MUTANTES-R1.md` **ainda não existe** (Task 7, passo 4). Os registros por task estão só na scratchpad da sessão (`mutantes-t2.md` a `mutantes-t6.md`), que pode ser apagada: se for preciso, o resumo abaixo é a fonte.
- Roadmap, validação e protótipo ficam em `rh-pesquisa/`, que **não está nesta máquina** (nem `marca/`, nem `praxis.psi/`).
- Fatias: R0 base de segurança (feito e na `develop`), R1 fluxo com dado fictício (backend quase pronto), R2 cobrança e exportação, R3 dado real.

## 6. Onde parou

**Feito no R1 (backend), tudo com revisão sonnet e mutantes:**
- Task 2: empresas-clientes e modelos de documentos (RLS, grants por coluna, modelo padrão de 7 itens, lock consultivo no PUT do modelo, nome com trim). 14 mutantes mortos.
- Task 3 ★: pessoa com dados cifrados (AAD por coluna, busca no app com teto de 500 e resposta de 50). 25 mutantes mortos. Inclui o fix `timeoutMs` opcional (teto 30000) em `TenantPrismaService.run`, que corrigiu um teste intermitente do armazenamento (5 MB passava de 5 s sob carga).
- Task 4: admissão, documentos copiados do modelo (instantâneo), link do candidato (token de 256 bits, só o hash SHA-256 no banco, validade de 7 dias), `calcularStatus`, `diasAteInicio` no fuso de São Paulo. 21 mutantes mortos; a corrida de 6 POSTs de link simultâneos mata o mutante sem o `FOR NO KEY UPDATE`.
- Task 5 ★: rotas públicas do candidato (`GET /publico/admissao`, `PUT .../dados`, `PUT .../documentos/:tipo`), policy `link_por_hash`, upload de até 5 MB (PDF, JPEG, PNG por bytes), limites por IP (20 falhas em 15 min) e por link (20 envios por hora), triagem antes do multer, três cabeçalhos de segurança. 41 mutantes, 38 mortos e 3 equivalentes justificados.
- Task 6: aprovar, marcar ilegível, ler arquivo, cancelar; `recalcularEstado` compartilhado com a rota pública. 17 mutantes mortos.

**Em andamento (não commitado):** Task 7 partes A e B, ver "Ponto de retomada imediato".

**NÃO verificado:**
- Corrida real do `FOR NO KEY UPDATE` dos e2e de conferência (só o SQL é testado por unitário; a guarda do `updateMany` mascara o resto).
- Queda no meio de um commit; testes repetidos 15 ou 30 vezes (só `publico.e2e` rodou 15 vezes); e2e em outros fusos (só unitários de data nos três fusos; `fluxo-r1` ainda não rodou).
- Memória real sob uploads simultâneos; comportamento atrás de proxy; igualdade de tempo de resposta entre casos de link inválido.
- Teste de carga, backup provado, MFA (fora da v1).
- Cabeçalhos de segurança públicos por `curl` direto (provados só por e2e e mutantes).

## 7. O que falta

1. Terminar a Task 7: validar ou refazer a extração do `ConferenciaService` (SOLID, sem mudar contrato nem comportamento), concluir `fluxo-r1.e2e-spec.ts` (dois escritórios, fluxo completo, isolamento, auditoria, sem vazamento de `hashToken`, `v1.` ou token cru; rodar nos três fusos), revisão sonnet com mutantes sobre a extração, integração real com `curl` do fluxo completo, `docs/MUTANTES-R1.md`, números verdes neste handoff e R1 marcado na SPEC.
2. Perguntar ao dono, em frase completa, se aprova o merge de `feat/r1-fluxo` na `develop`. Depois: merge `--no-ff`, testes na `develop` e atualizar este handoff. Push só a pedido.
3. O dono leva `docs/CONTRATO-R1.md` e `docs/TELAS-R1.md` ao Claude Design para as telas.
4. Em paralelo, sem depender do código: conversa do dono com quem opera o DP e com o sócio.
5. Depois do R1: planos do R2 (mensagem de cobrança, novo link com contagem, exportação CSV) e do R3 (dado real).

## 8. Desafios e riscos

- Hipótese de produto não validada (veredito Fraco), dado pessoal sensível, papéis da LGPD indefinidos, sem MFA nem antivírus na v1 (spec, seção 12).
- **`trust proxy` não configurado:** atrás de proxy, todos os candidatos dividem um contador de IP e 20 falhas de qualquer um bloqueiam todos. Decisão de infraestrutura na hora de hospedar (README tem a orientação).
- Contadores de limite em memória: valem para uma instância só.
- Uploads sem login ainda podem ocupar até ~5 MB de memória por requisição antes de o link ser validado: precisa de limite de taxa ou conexões no proxy ou WAF.
- Tempo de resposta de link cancelado ou com módulo desligado é um pouco maior que o de token inexistente (só vazaria para quem já tem o token de 256 bits).
- A listagem de admissões decifra a pessoa linha a linha (até 50): custo a observar.
- Limitações aceitas: `criarEscritorio` aceita `escritorioId` opcional só para teste; auditoria do comando grava uma linha `CRIOU Escritorio`; `WITH CHECK` omitido e `NULLIF` são equivalentes em comportamento (testes de catálogo fixam o texto); `DocumentosService` acessa o Prisma direto (padrão do projeto); a mesma pessoa pode ter admissões em empresas diferentes (Pessoa sem `empresaClienteId`); o detalhe da admissão não mostra `conferidoEm` nem quem conferiu (ficam no banco).
- Duas decisões de contrato registradas: 404 genérico `link invalido` também para admissão cancelada; 409 `admissao fechada` só para admissão COMPLETA com link vigente.

## 9. Decisões abertas do dono

- Aprovar o merge do R1 na `develop` (quando a Task 7 terminar).
- Enviar a `develop` ao remoto (hoje só local) e decidir o destino da `feature/r0-base` remota.
- Versionar ou não o `graphify-out/`, o `CLAUDE.md` e o `.claude/` gerados pelo graphify.
- Campos reais do candidato e lista real de documentos (hoje: 7 tipos suposição minha; obrigatórios todos menos `FOTO_3X4` e `TITULO_ELEITOR`; telefone só aceita dígitos e máscara, sem `+`).
- Onde hospedar o ambiente de teste (e o `trust proxy`).
- Formato de exportação da folha (R2); retenção dos documentos; quem revisa a política de privacidade antes do R3.

## 10. Regras do dono

- **Regra importantíssima: sempre seguir Clean Architecture, Clean Code e SOLID.** O revisor reprova o que violar; briefs de subagente repetem a regra.
- **Regras de git:** `master` = produção, `develop` = testes; nunca commit direto de feature nelas. Demanda nova abre `feat/<nome>` ou `fix/<nome>` a partir de `develop`; ao terminar, merge `--no-ff` em `develop`; merge em `master` só a pedido explícito. Commits separados, caminhos explícitos, nunca amend nem reset. Nesta máquina vale a regra mais restritiva: **nunca push e nunca apagar branch remota sem pedido.**
- Nunca segredo no chat, commit ou documento. Não criar remoto sozinho.
- Subagentes: dev em haiku, revisão e correção em sonnet, esforço medium, um por vez; item de segurança sempre com revisor; o agente principal confere de forma independente.
- **Execução leve nesta máquina** (seção 4).
- Resposta curta e objetiva (caveman no chat, prosa normal em arquivos); toda resposta fecha com Lista, Recomendação e Próximo passo.
- Marca Praxis: preto `#0B0B0C`, branco, azul céu `#38B6FF`; fontes Red Hat Display e Red Hat Text.

## 11. Onde estão os detalhes

Spec: `docs/SPEC.md`. Design e plano do R1: `docs/superpowers/specs/` e `docs/superpowers/plans/`. Contrato: `docs/CONTRATO-R1.md`. Telas: `docs/TELAS-R1.md`. Mutantes do R0: `docs/MUTANTES-R0.md`. Licenças: `docs/LICENCAS.md`. Como rodar o backend: `backend/README.md`. Grafo de código: `graphify-out/` (rodar `graphify query "<pergunta>"` antes de caçar no código; `graphify update .` depois de alterar código).
