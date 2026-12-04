# Front do analista (praxis.rh)

SPA Angular 20 (standalone, signals) do painel do escritório. Serve em `/app/`;
a API fica na mesma origem, na raiz (`/auth`, `/admissoes`, `/empresas`, `/pessoas`, `/saude`).

## Como rodar em dev

1. Backend no ar em `http://127.0.0.1:3000` (ver `../backend/README.md`), com
   `PRAXIS_RH_ORIGENS` incluindo `http://localhost:4200` (o proxy do dev mantém a
   `Origin` do navegador — `changeOrigin: false` de propósito, senão o CSRF reprova).
2. `npm install`
3. `npm start` → `http://localhost:4200/app/` (o proxy `proxy.conf.json` encaminha as rotas da API).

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
