# Plano: app na raiz do domínio, landing em "/" e API em "/api" (2026-12-11)

Decisões do dono (2026-12-11): (1) tirar o `/app/` das rotas do app; `rh.praxishq.com.br/` serve a landing, `/login` o login e as demais rotas do app continuam iguais, sem o prefixo; (2) a API passa a ficar em `/api/`, com o nginx tirando o prefixo antes de repassar ao backend (backend sem mudança de rotas); (3) `/app/*` redireciona para `/*` (links de e-mail já enviados continuam valendo); (4) a landing ganha um link "Entrar" para `/login` na navbar; (5) domínio da landing: `rh.praxishq.com.br` (assumido pelo handoff; o dono não corrigiu).

## Por que /api
As rotas do app e as da API têm os mesmos nomes (`/pessoas`, `/admissoes`, `/ponto`, `/ausencias`, `/lembretes`, `/folha`, `/empresas`, `/inicio`). Sem prefixo, abrir a tela e chamar a API caem no mesmo endereço. `/api/` separa os dois sem mexer no backend.

## Mudanças
1. **Front (`frontend/`).** `angular.json` `baseHref` de `/app/` para `/`; as chamadas HTTP passam a usar base `/api` (ponto único no núcleo HTTP; nenhuma tela monta URL de API sozinha); `proxy.conf.json` do `ng serve` com o prefixo `/api` (reescrevendo para a raiz do backend); trechos com `/app/` fixo (`main.ts`, `montar-mensagem-link.ts` e specs); `playwright.config.ts`, `e2e/servidor.mjs` e os 57 pontos do harness e2e/visual.
2. **Backend.** Só o link do e-mail de admissão em `backend/src/admissoes/email-admissao.ts`: `${base}/app/admissao/${token}` vira `${base}/admissao/${token}`; ajustar specs e `backend/test/mensageria-admissoes.e2e-spec.ts`. O `Path` do cookie de renovação continua `/auth`; o nginx reescreve com `proxy_cookie_path /auth /api/auth`.
3. **nginx.** `frontend/nginx.conf` e o da VPS (repositório `Jcamihao/infra-vps`, `apps/praxis-rh`, aplicado pelo dono): `location = /` e `/contratar` servem a landing estática (build separado em `landing/`); `location /api/` com `proxy_pass http://backend:3000/` (barra final tira o prefixo) e cabeçalhos como hoje; `location ^~ /app/` com `return 301` para a mesma rota sem `/app`; o resto cai no `index.html` do app. Resolver colisão de arquivos entre os dois builds (nomes iguais em `assets/` ou ícones): conferir as listas de arquivos e, se houver nome repetido, mover os da landing para uma pasta própria.
4. **Landing.** Link "Entrar" para `/login` na navbar e no menu do celular (muda a referência aprovada: atualizar a referência versionada, o texto-contrato e o harness de pixel, com o dono ciente); canonical, Open Graph, JSON-LD e sitemap para o domínio `rh.praxishq.com.br`.
5. **Docs e scripts.** `README.md`, `docker-compose.yml`, `frontend/Dockerfile`, `scripts/`, `docs/HANDOFF.md`, `docs/PLANO-LANDING.md`.

## Ordem
Branch `feat/rotas-sem-app` a partir da `develop`. A etapa 5 da landing (SEO) termina antes, em `feat/landing-angular`. 1) backend (link) com testes; 2) front (baseHref, base `/api`, proxy) com specs; 3) nginx do repositório; 4) e2e/harness atualizados e rodados; 5) landing: "Entrar" e domínio, depois do merge das duas branches; 6) docs. Subagentes: haiku para trocas mecânicas, sonnet para nginx e para o harness; revisor obrigatório no nginx e no cookie de renovação (sessão).

## Critério de pronto
- Rotas do app abrem sem `/app`; `/` mostra a landing; `/login` mostra o login; `/app/x` redireciona para `/x`.
- Login, renovação de sessão (cookie de refresh enviado a `/api/auth/renovar`) e logout funcionam em pilha real; CSRF e CORS continuam valendo; link de admissão do candidato abre sem `/app`.
- Specs do front e do backend, e2e do app e harness visual passando.

## Como a imagem é construída
- O `frontend/Dockerfile` tem CONTEXTO NA RAIZ do repositório: `docker build -f frontend/Dockerfile .` (estágio do app, estágio da landing e `nginx:1.27-alpine` com app em `/usr/share/nginx/html`, landing em `/usr/share/nginx/landing`, `frontend/nginx.conf` e snippets de `frontend/nginx/`). O `.dockerignore` fica na raiz. O `backend/Dockerfile` e o contexto `./backend` não mudam. O `docker-compose.yml` já usa `context: .` e `dockerfile: frontend/Dockerfile`.
- Mudança necessária na infra (repositório do dono, `Jcamihao/infra-vps`), workflow `praxis-rh-images.yml`, passo do frontend: `context: .` e `file: frontend/Dockerfile` (antes `context: ./frontend`). Sem isso o build de produção falha (não acha `landing/`).
- O nginx do host da VPS continua apontando para a porta 4260 do contêiner, sem mudança. Ele não precisa de regra por rota: o nginx do contêiner decide landing, app e `/api/`.

## Riscos e limitações
- Cookie de refresh: se o `proxy_cookie_path` falhar, a sessão não renova (testar em pilha real com nginx).
- Colisão de nomes entre a landing e o app no mesmo domínio (assets).
- Links de e-mail antigos dependem do redirecionamento `/app/*`.
- Marcadores e favoritos de `/app/...` dependem do mesmo redirecionamento.

## Não verificado
Nada foi implementado. O nginx da VPS não foi lido (só o do repositório); a aplicação na VPS é do dono.

## Estado da implementação (2026-12-11)
Feito em `feat/rotas-sem-app`: backend (link `/admissao/<token>`), front (baseHref `/`, interceptor `/api` por último na cadeia, Início em `/inicio`), nginx (landing em `/` e `/contratar`, API em `/api/`, `/app/*` 301, CSP por rota, cookie de renovação em `/api/auth`), e2e/harness sem `/app`, landing com "Entrar" para `/login`, domínio `rh.praxishq.com.br` e botões do Google Forms.

**Regras fixadas na revisão de segurança:** `location ^~ /api/` (regex de arquivo estático não rouba `/api/x.xml`); redirecionamento de `/app/*` nunca para `//` nem `\\`; HTML do app nunca recebe a CSP da landing; sem script de terceiros na landing (connect-src só `self`).

**Verificado:** nginx real com backend falso (matriz de curl) e com backend real (`rotas.e2e.ts`: login, recarga, renovação via `/api/auth/renovar`, logout, CSP e hash do `onload`); specs do front e da landing; harness visual da landing sem desvio; build do front e `tsc` do backend após o merge da develop.
**NÃO verificado:** `docker build` real da imagem; nginx do host da VPS e Cloudflare; fluxos e2e antigos (seletores de UI desatualizados, falham também por causa da UI, não das rotas); fixture da Folha f2/f3; clique real nos botões do Forms.
**Para publicar:** os dois links do Google Forms em `landing/src/environments/environment.ts` (o build de produção da landing falha enquanto forem placeholders); workflow da infra com `context: .` e `file: frontend/Dockerfile`.
