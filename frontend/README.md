# Front do analista (praxis.rh)

SPA Angular 20 (standalone, signals) do painel do escritório. Serve na raiz (`/`);
a API fica na mesma origem, na raiz (`/auth`, `/admissoes`, `/empresas`, `/pessoas`, `/saude`).

## Como rodar em dev

1. Backend no ar em `http://127.0.0.1:3000` (ver `../backend/README.md`), com
   `PRAXIS_RH_ORIGENS` incluindo `http://localhost:4200` (o proxy do dev mantém a
   `Origin` do navegador — `changeOrigin: false` de propósito, senão o CSRF reprova).
2. `npm install`
3. `npm start` → `http://localhost:4200/` (o proxy `proxy.conf.json` encaminha `/api` para a API).

Cookies `SameSite=Strict`: o front só funciona na mesma origem da API (dev via proxy;
produção servindo `dist/frontend/browser` atrás do mesmo host).

## Scripts

- `npm run build` — build de produção (sai em `dist/frontend/browser`).
- `npm test` — testes de unidade.
- `npm run lint` / `npm run format:check` — estilo (mesmo padrão do backend).

## Executor de teste (decisão registrada)

`ng test` usa o runner **Vitest com jsdom** do Angular 20
(builder `@angular/build:unit-test`, `runner: vitest`). Escolhido porque o plano
exige executor de unidade sem navegador; o Karma padrão exige Chrome. Karma foi
desinstalado. Os specs importam `describe/it/expect` de `'vitest'`.

## Diálogos (decisão da Task 7)

Diálogos usam a casca própria `compartilhado/dialogo-modal` (foco no primeiro
botão, Esc e botão Fechar). Não se instalou `@angular/cdk`: a casca cobre o
necessário e evita dependência nova. Foco preso dentro do diálogo fica como
limitação aceita; se a revisão de acessibilidade pedir, reavaliar o CDK.

## Estrutura (Clean Architecture por funcionalidade)

- `src/app/nucleo/` — interceptores (CSRF, sessão, erro) e configuração.
- `src/app/compartilhado/` — componentes visuais sem regra de negócio.
- `src/app/funcionalidades/{auth,admissoes,empresas}/{dominio,aplicacao,infra,apresentacao}/`.
- `src/styles/tokens/` — tokens e fontes do design (ver `design/README.md` sobre a origem).

## Fontes

Red Hat Display e Red Hat Text, TTF variável, licença SIL OFL 1.1 (cópias em
`src/assets/fonts/`). Sem CDN externa. Registro em `../docs/LICENCAS.md`.

## Candidato (link público)

Rota `/admissao/<token>`, fora da moldura e sem login. O token fica só em memória (`TokenDoLink`): a página o tira da barra com `Location.replaceState`, e recarregar leva à tela de link inválido. As chamadas `/publico/*` não levam cookie nem `x-csrf-token`. Os cabeçalhos `Referrer-Policy: no-referrer` e `X-Robots-Tag: noindex` ficam no `index.html` e no servidor do e2e.

## Testes e2e (Playwright)

- Executor: `@playwright/test` pinado em 1.65.2 (sem `^`), só Chromium, um worker, sem paralelismo.
- Config: `playwright.config.ts`, dois projetos: `desktop` (1440x900) e `celular` (390x844, `isMobile`). Fluxo do analista: `e2e/fluxo-analista.e2e.ts` (só desktop: dados compartilhados). Fluxo do candidato: `e2e/fluxo-candidato.e2e.ts` (roda nos dois, cada um com empresa e admissão próprias). Helpers comuns: `e2e/comum.ts`.
- Servidor do front: `e2e/servidor.mjs`. Serve o build de produção na raiz (`/`) e repassa `/api/*` ao Nest sem o prefixo `/api`, na mesma
  origem (cookies SameSite=Strict), reescrevendo o `Path` do cookie `/auth` para `/api/auth` como o nginx. Sem dependências além do Node.
- Chromium: `npx playwright install chromium`. No Linux, se faltar `libasound.so.2` e não houver
  root, `apt-get download libasound2t64`, `dpkg -x` numa pasta própria e `LD_LIBRARY_PATH` só para o teste.

Rodada (banco novo a cada uma; portas 5437, 3210 e 3200 precisam estar livres):

1. Build: `npm run build` no `backend/` (gera `dist/main.js`) e `npx ng build` aqui (o `angular.json` já usa `baseHref` `/`).
2. Postgres descartável: `docker run -d --rm --name praxis-rh-e2e-pg --memory 384m --cpus 0.5 -e POSTGRES_PASSWORD=<gerada> -p 127.0.0.1:5437:5432 -v <raiz>/docker/initdb:/docker-entrypoint-initdb.d:ro postgres:16-alpine`.
3. Migrations, no `backend/`: `DATABASE_URL=<papel app> DATABASE_URL_OWNER=<papel owner> npx prisma migrate deploy`.
4. Escritório e ADMIN: `DATABASE_URL_OWNER=<owner> node dist/ferramentas/criar-escritorio.js --nome "..." --email "..." --nome-admin "..."`. Mostra um convite de uso único (72 horas); o aceite é por `POST /publico/convite/aceitar` com `{token, senha}` (a tela vem na fatia 4).
5. ANALISTA: não há comando nem rota para criar usuário não-admin. A rodada insere a linha direto na
   tabela `Usuario` (papel `ANALISTA`, hash bcrypt custo 12) como superusuário do contêiner descartável.
6. Nest: `PORT=3210 PRAXIS_RH_ORIGENS=http://127.0.0.1:3200 DATABASE_URL=<app> DATABASE_URL_OWNER=<owner> PRAXIS_RH_MASTER_KEY=<npm run -s chave:gerar> PRAXIS_RH_JWT_SECRET=<openssl rand -base64 48> node dist/main.js`.
7. Front: `E2E_PORTA_FRONT=3200 E2E_URL_API=http://127.0.0.1:3210 node e2e/servidor.mjs`.
8. Teste, aqui: `E2E_URL_API=http://127.0.0.1:3210 E2E_ADMIN_EMAIL=... E2E_ADMIN_SENHA=... E2E_ANALISTA_EMAIL=... E2E_ANALISTA_SENHA=... npm run e2e`.
9. Derrubar tudo (front, Nest, contêiner) e confirmar com `ss -ltn` que 3200, 3210 e 5437 ficaram sem listener.

Senhas e chaves são geradas na hora (`openssl rand`) e passadas só por variável de ambiente: nada vai
para arquivo ou commit. O candidato é simulado por chamadas diretas à rota pública da API com o header
`x-link-token`; o restante do fluxo passa pela tela.
