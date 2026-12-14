# Praxis RH · landing (rh.praxishq.com.br; "Entrar" aponta para /login desde 2026-12-11, por decisão do dono)

Site estático institucional do Praxis RH, sistema de RH para empresas. HTML, CSS e JS puros, sem build e sem bibliotecas. O app fica em rh.praxishq.com.br/login (mesmo domínio).

## Estrutura
- `index.html` landing: topo, problema (01), módulos (02), como funciona (03), em breve (04), segurança (05), perguntas (06), chamada final, rodapé.
- `contratar/index.html` formulário de contratação. Fora da navbar, `noindex`, fora do sitemap.
- `assets/css/site.css` todos os estilos (mobile first).
- `assets/js/main.js` menu do celular, seção ativa, validação e envio dos formulários (CNPJ com dígito verificador, máscaras).
- `assets/js/config.js` endereços do serviço de formulários. Com `SEU_ID`, o envio é simulado.
- `assets/img/<tela>-desk-960|1600.webp` (16:10) e `<tela>-cel-390|780.webp` (390×844): capturas do app. Telas: inicio, pessoas, admissao, ferias, ponto.
- `assets/fonts` Red Hat Display (700, 900) e Red Hat Text (400, 500, 700), auto-hospedadas.
- `_headers` cabeçalhos para Netlify/Cloudflare Pages. `robots.txt`, `sitemap.xml`.

## Para rodar
`python3 -m http.server 8000` na raiz e abra http://localhost:8000.

## Regras de marca e texto
- Cores: fundo #f4f4f2, preto #0b0b0c, cinza #55555a, apoio #ededea/#dededa/#c9c9c5, branco, azul #38b6ff só em acentos e foco, botão escuro #1a1a1c. Texto sobre azul é sempre preto. Azul nunca em texto corrido sobre branco.
- Cantos: cartões 20px, campos 12px, botões em pílula. Alvo de toque mínimo 44px, foco visível, contraste AA.
- Logo em texto: "praxis" + ponto azul + "rh" (sem ponto final). Títulos curtos fecham com o ponto azul (`<span class="dot">.</span>`).
- Tom técnico-institucional, português do Brasil, "você" e "a gente". Sem jargão de desenvolvimento, sem superlativos, sem emoji, sem preços.
- Os textos das seções vêm do briefing e devem ser mantidos como estão.
- Não afirmar "conforme a LGPD".

## Pendências
- Trocar `SEU_ID_*` em `assets/js/config.js` (e `connect-src` em `_headers` se mudar de serviço).
- Botões "Testar grátis por 14 dias" (`data-demo`) apontam para o Google Forms do teste grátis (placeholder `SEU_ID_TESTE_GRATIS` na referência).
- E-mail de contato provisório: contato@praxishq.com.br.
