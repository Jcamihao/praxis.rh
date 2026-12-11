# Harness visual (referência x app)

Mede o quanto o app se parece com a referência do dono (`frontend/design/referencia-2026-12-10`).

## Como rodar
1. Build do front: `cd frontend && npx ng build` (gera `dist/frontend/browser`).
2. Sobe o app de produção sem backend: `node e2e/servidor.mjs` (porta 3200).
3. Em outro terminal, um projeto por vez: `npx playwright test e2e/visual --project=desktop` e depois `--project=celular`.

A referência é servida pelo próprio teste em `127.0.0.1:3300` (ou porta livre, se 3300 estiver ocupada).
A API é mockada no teste: `/auth/eu` devolve um administrador; as demais rotas da API devolvem 500.
Logo: o harness mede moldura e Início com dados vazios, não igualdade de dados.

## Saída
`e2e/visual/saida/` (ignorada pelo git): PNG de referência, app e diff por projeto, e `medicao-<projeto>.json`.
No diff, vermelho = pixel diferente; cinza claro = igual.

## Mapa de telas
`telas.ts` copia o objeto P do casco (30 entradas, não 28). `rotaApp: null` = rota ainda não existe no app.

## Limites
- Fontes e ícones vêm de CDN (Google Fonts e unpkg): sem internet a referência sai sem eles.
- Só o topo e o Início são medidos; as demais telas do mapa ainda não têm teste.
