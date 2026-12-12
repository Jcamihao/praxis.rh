# Landing do Praxis RH · rh.praxishq.com.br

Site estático (HTML, CSS e JS puros, sem bibliotecas). Basta publicar esta pasta em qualquer hospedagem estática (Netlify, Cloudflare Pages, Vercel, S3, GitHub Pages).

## Páginas
- `/` landing institucional.
- `/contratar/` formulário de contratação. Não aparece na navbar, fica fora do sitemap e tem `noindex`. Envie o link depois da demonstração.

## Antes de publicar
1. **Envios de formulário**: em `assets/js/config.js`, troque `SEU_ID_AVISO` e `SEU_ID_CONTRATAR` pelos endereços do seu serviço de formulários (Formspree, Getform, Basin…). Enquanto o texto `SEU_ID` estiver lá, o envio é simulado e nada sai do navegador. Os dados vão como JSON no corpo de um POST, nunca na URL. Se trocar de serviço, ajuste também o `connect-src` em `_headers`.
2. **Agendar demonstração**: os botões apontam para `mailto:contato@praxishq.com.br`. Se usar uma agenda (Calendly, Google Agenda), troque os links com `data-demo` em `index.html`.
3. **E-mail de contato**: `contato@praxishq.com.br` é provisório. Procure e troque em `index.html`, `contratar/index.html` e no JSON-LD.
4. **Capturas do app**: ficam em `assets/img`, em duas versões por tela: `<tela>-desk-960/1600.webp` (computador, 16:10) e `<tela>-cel-390/780.webp` (celular, 390 × 844). Telas: `inicio`, `pessoas`, `admissao`, `ferias`, `ponto`. Para atualizar, exporte novas capturas no mesmo tamanho e mantenha os nomes.

## Detalhes
- Fontes Red Hat Display e Red Hat Text hospedadas no próprio site (`assets/fonts`), sem chamadas ao Google.
- `_headers` traz cabeçalhos de segurança e cache para Netlify e Cloudflare Pages.
- SEO: título, descrição, canonical, Open Graph, Twitter Card, JSON-LD (Organização, Software e Perguntas frequentes), `robots.txt` e `sitemap.xml`.
- Acessibilidade: link para pular ao conteúdo, foco visível, alvos de toque de 44 px, menu do celular com `aria-expanded` e Esc, acordeão nativo (`details`), erros anunciados ao leitor de tela.
