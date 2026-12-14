# Harness visual (referência x Angular)

Prova que a landing Angular é visualmente igual à referência estática `design/referencia-2026-12-11` (o contrato; único ajuste: link "Entrar" para `/login` e domínio `rh.praxishq.com.br` em canonical, og, JSON-LD, sitemap e robots, feitos em 2026-12-11 por decisão do dono; formulários trocados por botões do Google Forms em 2026-12-11 por decisão do dono; texto trocado para Testar grátis por 14 dias em 2026-12-14 por decisão do dono).

## Como rodar

1. Builds: `npm run visual:build` (produção em `dist/landing`, desenvolvimento em `dist/landing-dev`). O build de produção falha enquanto os links do Google Forms forem placeholders (veja o README); para medir, troque-os temporariamente por links válidos e reverta.
2. `LD_LIBRARY_PATH=/home/caminhao/.local/lib npm run visual` (um projeto de largura por vez: 390, 768, 1440; ou `npx playwright test --project=l390`).

O global-setup sobe três `python3 -m http.server` (referência, produção, desenvolvimento) em portas livres conferidas com `ss -ltn` e, no fim, derruba e confirma que ficaram sem listener.

## O que mede

- Matriz: `/` e `/contratar/` x 390, 768, 1440; página inteira mais recorte por seção (bounding box do mesmo seletor nos dois lados).
- Estados: menu aberto (390), pergunta aberta, foco por Tab no primeiro botão.
- Estilos computados dos elementos-chave e imagens (`src`, `srcset`, `sizes`, `currentSrc`), sem pixel.
- Console do build de desenvolvimento sem erro nem aviso (hidratação) e controle negativo (o diff enxerga 2 px).

## Limiares

- Cor: distância YIQ do pixelmatch com limiar 0,1 (sem detecção de antialiasing).
- Falha se a altura da página ou da seção diferir mais de 1 px, ou se mais de 0,1% dos pixels diferir.

## Estabilidade

Fuso America/Sao_Paulo, pt-BR, escala 1, movimento reduzido, animações e transições desligadas por CSS nos dois lados, fontes prontas, imagens lazy forçadas por rolagem, ano do rodapé fixo em 2026.

## Saída

`test-results/visual/<largura>/` (ignorada pelo git): capturas `--referencia`, `--angular`, `--diff` (vermelho = diferente; só sai quando há diferença) e `medicao.json`.
