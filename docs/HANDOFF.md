# praxis.rh: handoff (passagem de bastão, estado em 2026-12-01)

Este documento é para quem continuar o projeto sem ter visto a conversa. Leia inteiro antes de mexer.

## Ponto de retomada imediato

O backend do R0 está completo (Tarefas 1 a 9 do plano), com gates verdes e mutantes revisados. **Em 2026-12-01 o dono aprovou e o R0 foi mergeado (`--no-ff`, commit `531fe58`) na `develop` local.** Não houve push: a `develop` só existe local. O próximo passo é o plano do R1 (ainda não escrito), em uma branch `feat/` nova a partir da `develop`.

## 1. Projeto

`praxis.rh` é admissão digital para escritórios de contabilidade, com módulos acopláveis (exemplos do dono: Pessoas, Admissão, Férias). O cliente que paga é o escritório; o usuário é o analista de DP dele; a empresa-cliente e o candidato recebem links. Dono: João Marcos (Praxis). Princípio que mais pesa: segurança verificável e simplicidade, com um trabalho por módulo.

## 2. Repositório

- Caminho local: `/home/caminhao/coding/praxis.rh`. Remoto: `git@github.com:Jcamihao/praxis.rh.git`. No remoto existe só `feature/r0-base`.
- Convenção de commit: Conventional Commits em português, caminhos explícitos, linha de coautoria. Esta máquina não tem identidade git global; os commits de 2026-12-01 usaram `-c user.name/user.email` por comando, com a autoria dos commits anteriores.
- **Branch de trabalho:** nenhuma aberta; o R0 está integrado. Branch atual: `develop` (local, sem push). `feature/r0-base` já está mergeada na `develop` e ainda existe local e no remoto (única branch do remoto; não foi apagada porque não houve PR e a regra do dono proíbe apagar remota sem pedido). Os commits de 2026-12-01 (`8fd95cb`, `8ce14fc`, `1985271`, `5f9a183`, `17e9dc0` e o merge `531fe58`) não foram enviados ao remoto.
- Próxima demanda: abrir `feat/<nome>` a partir da `develop` e registrar aqui.

## 3. Stack

Backend NestJS 11, Prisma 6.19, Postgres 16, Jest 30, bcrypt 6, Node 24 (v24.22.3 nesta máquina). Frontend Angular 20 (standalone, Signals), ainda não iniciado. Código de segurança foi adaptado do `praxis.psi` (cifra, RLS, auditoria, sessão), com autorização do dono, sem importar o psi.

## 4. Como rodar

Detalhes em `backend/README.md`. Resumo:

- Banco de teste descartável: `docker run -d --rm --name <nome> --memory 512m --cpus 1 -e POSTGRES_PASSWORD=postgres-dev -p 127.0.0.1:5437:5432 -v $PWD/docker/initdb:/docker-entrypoint-initdb.d:ro postgres:16-alpine`. Confirme com `ss -ltn` que a 5437 está livre. A 5432 desta máquina é de outro projeto (agilis): não tocar.
- Variáveis (só nomes): `DATABASE_URL` (papel `praxis_rh_app`), `DATABASE_URL_OWNER` (papel `praxis_rh_owner`), `PRAXIS_RH_MASTER_KEY`, `PRAXIS_RH_JWT_SECRET`, `PRAXIS_RH_ORIGENS` (obrigatória para o app subir), `PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE` (só nos testes), `PRAXIS_RH_ADMIN_SENHA` (só para o comando de criar escritório).
- Gates (em `backend/`): `npm run build`, `npm run lint`, `npm run format:check`, `npx jest --runInBand`, `npx jest --config test/jest-e2e.json --runInBand`, `npx jest --config test/jest-e2e-serial.json --runInBand`, `npm run scan:segredos`.
- Criar escritório e primeiro admin: `PRAXIS_RH_ADMIN_SENHA=... npm run escritorio:criar -- --nome "..." --email "..." --nome-admin "..."` (precisa de `npm run build` antes). Imprime só ids. Não existe cadastro público de escritório (decisão do dono confirmada em 2026-12-01).
- **Números verdes, 2026-12-01, conferidos pelo agente principal (sonnet 5.5) nesta máquina:** unitários 22 suítes e 284 testes; e2e paralelos 9 suítes e 118 testes; e2e seriais 5 suítes e 67 testes; build, lint e format limpos; scan de segredos ok (103 arquivos).
- **Integração real com curl, 2026-12-01 (app em `node dist/main` com `PORT=3917`, banco descartável):** login com e-mail em caixa diferente e espaços: 200; `GET /auth/eu`: 200 com o escritório e os módulos PESSOAS e ADMISSAO; senha errada: 401; sem cookie: 401; renovar: 204 e o acesso seguiu valendo; reuso do refresh antigo: 401 e a família é revogada; sair sem CSRF: 403; sair com CSRF: 204; acesso antigo e renovar depois de sair: 401. Cookies de acesso e refresh são httpOnly e o de CSRF é legível. A senha não aparece no log do app.
- Armadilhas do ambiente: Docker Desktop precisa estar ligado (integração WSL); `jest --maxWorkers` junto de `--runInBand` dá erro no jest 30, use só `--runInBand`; o `npm` avisa que os scripts de instalação de `bcrypt` e `prisma` não foram aprovados, mas build e testes passaram; `POST /auth/renovar` não exige CSRF (só Origin permitida), por desenho.
- Regra desta máquina (WSL cai com carga): rodar tudo leve (`nice -n 19 ionice -c3`, `--runInBand`, contêiner com `--memory 512m --cpus 1`, um mutante por vez). Está em `~/.agent-rules.md`.

## 5. Planos

- Spec: `docs/SPEC.md` (aprovada pelo dono em 2026-11-16). R0 marcado como feito na tabela da seção 2.
- Plano do R0: `docs/superpowers/plans/2026-11-16-r0-base.md` (9 tarefas, todas feitas). Planos de R1 a R3 só depois que o R0 fechar.
- Mutantes do R0: `docs/MUTANTES-R0.md`.
- Roadmap de módulos, validação e protótipo ficam em `rh-pesquisa/`, que **não está nesta máquina** (nem `marca/`, nem `praxis.psi/`). O handoff antigo apontava para `../../rh-pesquisa`.
- Fatias: R0 base de segurança (feito, aguarda merge), R1 fluxo com dado fictício, R2 cobrança e exportação, R3 dado real.

- Contrato da API do R1 (rotas, corpos, erros e pontos em aberto): `docs/CONTRATO-R1.md`.
- Briefing das telas do R1 para o Claude Design (painel e área do candidato): `docs/TELAS-R1.md`.

## 6. Onde parou

R0 completo em código e testes e mergeado na `develop` (testes rodados de novo na `develop` em 2026-12-01: unitários 284, e2e 118 e seriais 67 passando; build e lint limpos). A Tarefa 9 entregou `escritorio:criar`, `fluxo-r0.e2e`, `grants.e2e`, README e `.env.example`. A revisão de mutantes (tarefas 2 a 9) está em `docs/MUTANTES-R0.md`. Ambiente: nenhum banco nem servidor ficou rodando; portas 5437 e 3917 livres. Autores: dev em haiku, revisão em sonnet 5.5, conferência do agente principal.

**NÃO verificado:** corrida real do `FOR UPDATE` da renovação de sessão (só unitário mata esse mutante); queda no meio de um commit; testes repetidos 15 ou 30 vezes; outros fusos (não há lógica de data); teste de carga; backup provado; MFA (fora do escopo da v1); grants de Sessao, Arquivo, Auditoria e ModuloEscritorio só pelos testes das próprias tarefas.

## 7. O que falta

1. (Feito em 2026-12-01) Merge do R0 na `develop`. Push da `develop` e da `feature/r0-base` só a pedido do dono.
2. Plano do R1 (cadastro de empresa-cliente e modelo de documentos, criar admissão, link do candidato, painel do DP) e contrato back-front. R1 exige backend e frontend: usar subagentes com contrato em arquivo compartilhado.
3. Frontend Angular 20 (não iniciado).
4. Em paralelo, sem depender do código: conversa do dono com quem opera o DP e com o sócio (perguntas em `rh-pesquisa/validation-report.md`).
5. Opcional: e2e de concorrência que mate o mutante do `FOR UPDATE`.

## 8. Desafios e riscos

Ver seção 12 da spec. Principais: hipótese não validada (veredito Fraco), dado pessoal sensível, papéis da LGPD indefinidos, sem MFA nem antivírus na v1. Limitações aceitas: `criarEscritorio` aceita `escritorioId` opcional só para o teste de rollback (o comando de linha não o expõe); a auditoria do comando grava uma linha `CRIOU Escritorio`, não uma por módulo; `NULLIF` e `WITH CHECK` em Usuario são equivalentes na prática (ver mutantes).

## 9. Decisões abertas do dono

- Ver seção 13 da spec. Pergunte, não decida.
- Onde hospedar o ambiente de teste a partir do R1.
- Enviar a `develop` ao remoto (hoje só existe local) e decidir o destino da `feature/r0-base` remota.

## 10. Regras do dono

- **Regras de git:** `master` = produção, `develop` = testes; nunca commit direto de feature em nenhuma das duas. Demanda nova abre `feat/<nome>` (ou `fix/<nome>`) a partir de `develop`; ao terminar, merge `--no-ff` em `develop`; merge em `master` só a pedido explícito do dono. Repo novo nasce com `master` + `develop`. Em `Leke/` a principal é `main`, sem `develop`. Nesta máquina vale a regra mais restritiva: nunca push e nunca apagar branch remota sem pedido.
- Nunca push, deploy nem segredo no chat sem pedido. Não criar remoto sozinho.
- Dev com subagente haiku, revisão e correção com sonnet (esforço medium); item de segurança sempre com revisor sonnet; um subagente por vez; o agente principal confere de forma independente.
- Resposta curta e objetiva, modo caveman no chat, prosa normal em arquivos. Toda resposta fecha com Lista, Recomendação e Próximo passo.
- Marca Praxis em tudo: preto `#0B0B0C`, branco, azul céu `#38B6FF`; fontes Red Hat Display e Red Hat Text.

## 11. Onde estão os detalhes

Spec: `docs/SPEC.md`. Plano: `docs/superpowers/plans/2026-11-16-r0-base.md`. Mutantes: `docs/MUTANTES-R0.md`. Licenças: `docs/LICENCAS.md`. Como rodar o backend: `backend/README.md`. Pesquisa e padrões de segurança de origem: `rh-pesquisa/` e `praxis.psi/` (fora desta máquina).
