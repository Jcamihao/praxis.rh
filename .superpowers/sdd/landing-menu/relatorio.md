# Relatório landing-menu (sonnet, 2026-12-16)

## Feito
- pagina-landing.html: como-funciona antes de modulos; .num: como funciona 02, módulos 03 (html + comentários scss). Fundos: seções todas brancas com border-top, sem alternância por posição; nada a ajustar. Sem referência textual "seção 02/03".
- secao-ativa.ts (função pura secaoAtivaPorTopo) + spec (7 casos).
- observadores-navbar.ts: IntersectionObserver trocado por scroll passivo + resize + rAF; tops lidos em lote; linha = navbar + 35% da área útil; fim da página marca a última do menu; emite null no topo; limpa no destroy; sem window no SSR (roda em afterNextRender). scroll-padding-top existente (nav-h + 16px) cobre salto por âncora.
- Bolha: span.nav-pilula (navbar.html) + CSS em _navegacao.scss. translateX/width ~350 ms cubic-bezier(.34,1.4,.64,1), scale 1.08 no meio (keyframes a/b alternados por paridade). Cor do texto só muda em origem/destino. Sem seção: fade out. Primeira aparição sem deslizar. reduced-motion: sem transição. Mobile intacto. Resize recalcula.

## Testes (Node 24, ng test --watch=false, só arquivos tocados)
4 arquivos, 19 testes verdes: secao-ativa, observadores-navbar, navbar, pagina-landing. eslint (ts) limpo, prettier --check limpo, ngc --noEmit -p tsconfig.spec.json limpo.

## NÃO verificado
- ng build: node_modules do landing é symlink para praxis-wt-develop/frontend/node_modules (mesmas versões Angular), mas faltam @angular/platform-server e @angular/ssr; build falha em resolver. Não rodei npm install. Rode npm ci no landing e ng build.
- Prova visual/screenshots: sem build/serve, não feita. Animação (elasticidade, esticar) não vista no navegador.
- Firefox/Safari, teclado, leitor de tela, comparação com o design.
- node_modules (symlink) está no .gitignore; remova se quiser.
