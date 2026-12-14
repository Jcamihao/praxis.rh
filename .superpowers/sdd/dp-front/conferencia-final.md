# Conferência final do front do DP — 2026-12-14

Branch `feat/dp-front` (topo `6839de5`), worktree
`/home/caminhao/coding/praxis-wt-develop`. Nada feito contra API simulada
desta vez: pilha real.

## Verificado (executado)

- `ng build`: bundle inicial **509,15 kB** (orçamento 500 — aviso, não erro;
  base antes do DP era 505,35). Aviso pre-existente de orçamento CSS em
  `tela-configuracoes` (9,53 kB vs 8 kB). Nenhuma outra quebra de orçamento.
- `graphify update .`: 11331 nós, 28987 arestas, 633 comunidades.
- Stack real: Postgres 16 descartável na 5437 (contêiner com todas as
  migrations, removido depois), Nest de produção na 3210, `servidor.mjs` na
  3200, módulo DP ligado via SQL. Seed pela API: empresa, 3 pessoas com
  vínculo, 3 ASO, 2 CAT, 1 afastamento, 1 admissão COMPLETA (estado gravado
  por SQL direto — precedente já registrado no handoff) → checklist
  instanciado com 5 passos.
- 14+4 capturas em Chromium real (`/tmp/capturas-dp/`): painel DP,
  checklists (vazio e cheio), lista e detalhe de ASO, diálogo de assinatura,
  CAT, afastamentos, PGR, pessoas (lista, linha expandida, detalhe com aba
  Saúde), celular 390×844 (painel, ASO, checklists, CAT). Zero erros de
  console e zero `pageerror` em todas as navegações.
- **Esc no DialogoAssinar confirmado em navegador real**: abre, Esc fecha,
  foco volta ao botão Assinar. O teste instável da constante
  (`textos-dp.ts` undefined) não se reproduziu: diálogo renderiza todos os
  textos.
- Item 7 da revisão confirmado: aba Saúde da pessoa chama `GET /dp/cats`
  sem filtro (lista toda do escritório) e filtra no cliente; ASO e
  afastamentos vão com `?vinculoId=`.

## Achados novos desta conferência

1. **Bug visual (pré-existente da develop, fora do DP):** lista de Pessoas
   mostra "1 pessoa · **null** na empresa" quando o módulo PONTO está
   desligado — o backend devolve `naEmpresa: null` de propósito
   (`painel-regras.ts:63`) e `tela-pessoas.html:89` concatena sem guarda.
   Intro duzido em `2d9d3dc`, presente na develop. Não corrigi aqui (fora do
   escopo da branch; correção = guarda no template + teste).
2. Passo "Benefícios" do checklist aparece como **Analista** na tela (valor
   do backend). A decisão pendente do dono era design=Administrador vs
   backend=Analista — a tela hoje mostra o valor do backend.
3. Bloco "Ativos sem ASO" do painel inclui Ana como "Retorno pendente"
   (tem ASO admissional, mas tem afastamento aberto) — plausível pela regra
   de ASO de retorno; conferir intenção com o dono.

## NÃO verificado

- Comparação lado a lado com os recortes do design (fiz composição, não
  pixel a pixel).
- Teclado/axe de ponta a ponta; Firefox/Safari.
- Fluxo completo de assinatura com anexo (o ASO fica sem assinatura — o
  diálogo foi aberto e fechado, sem gravar).
- Tela "Periodicidade" (rota existe na moldura, não capturei).

## Estado

- Nenhum arquivo de código alterado nesta conferência.
- Capturas em `/tmp/capturas-dp/` (fora do git).
- Banco descartável, credenciais e chaves removidos.
