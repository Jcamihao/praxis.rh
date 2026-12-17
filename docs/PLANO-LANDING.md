# Plano: landing do Praxis RH em Angular (2026-12-11)

Objetivo: reproduzir **exatamente** a landing estática entregue pelo design (`landing/design/referencia-2026-12-11`, vinda de `praxis-rh-landing.zip`) como projeto Angular 20, mesmo visual, mesmo texto, mesmos comportamentos. A referência é o contrato: nada de texto, cor ou espaçamento novo. Mesmo esquema do front do app (zip versionado como referência, plano, harness de comparação visual).

## Decisões desta fase (revisáveis pelo dono)
- Projeto separado em `landing/` (irmão de `frontend/` e `backend/`), não dentro do app. Motivo: domínio e hospedagem próprios (praxishq.com.br), SEO e nenhum acoplamento com login ou API.
- **Pré-renderização estática (SSG)** com `@angular/ssr` nas rotas `/` e `/contratar`, para o HTML sair completo (SEO, Open Graph, JSON-LD). Sem servidor Node em produção: a saída é uma pasta estática. Dependência nova: `@angular/ssr` (mesma versão do Angular 20 do app).
- Mesma stack do `frontend/`: Angular 20 standalone, signals, SCSS, Vitest, eslint e prettier do projeto. Sem biblioteca de UI.
- Fontes Red Hat auto-hospedadas e imagens webp da referência copiadas para `public/`. `_headers`, `robots.txt`, `sitemap.xml` vão junto na saída.

## Mapa da referência para o Angular
- Navbar (menu do celular com `aria-expanded` e Esc, seção ativa ao rolar), Topo, Problema, Módulos (4 cartões com imagem desktop e celular, `srcset`), Como funciona (6 passos), Em breve (formulário "Quero ser avisado"), Segurança, Perguntas (acordeão com `details`), Chamada final, Rodapé.
- Página `/contratar`: fora da navbar, `noindex`, fora do sitemap; formulário com validação, máscara e dígito verificador de CNPJ.
- Envio de formulários: serviço único que faz POST em JSON ao endereço configurado; com `SEU_ID` no endereço o envio é simulado (como na referência). O endereço vem de arquivo de ambiente, não de `window`.
- Botões "Agendar demonstração": o mesmo destino da referência (`mailto:` provisório) até o dono escolher a agenda.

## Estrutura (segue o padrão do app)
`landing/src/app/{nucleo,compartilhado,funcionalidades}`. Cada seção é um componente de apresentação; a validação de CNPJ e o envio do formulário ficam em funções e serviços puros, com testes.

## Critério de pronto
1. Textos idênticos à referência (comparação automática do texto visível por seção).
2. Comparação visual em 390, 768 e 1440 px: captura da referência (servida estática) contra a do Angular, diferença abaixo do limite acordado por seção, sem ajuste a olho.
3. Comportamentos: menu do celular, seção ativa, acordeão, validação e envio simulado dos dois formulários, foco visível, teclado.
4. `ng build` gera as 2 páginas pré-renderizadas com metadados e JSON-LD; Lighthouse de acessibilidade e SEO sem queda em relação à referência.
5. Vitest, eslint e prettier limpos; sem aviso de orçamento novo.

## Etapas (uma de cada vez; pixel com sonnet; mudança curta com haiku)
1. Esqueleto do projeto Angular, SCSS global com as variáveis da referência, fontes e imagens, rotas e pré-renderização rodando com uma página vazia.
2. Seções da landing (navbar até rodapé), texto e visual da referência.
3. Página Contratar e formulário Em breve, com validações e serviço de envio.
4. Harness de comparação visual contra a referência e correções de diferença.
5. SEO (metadados, JSON-LD, sitemap, robots, cabeçalhos), build final e revisão.

## Pendências do dono (vêm da referência)
Endereço do serviço de formulários (Formspree ou outro, nunca segredo no repositório), ferramenta de agenda para os botões de demonstração, e-mail de contato definitivo (definido pelo dono em 2026-12-17: tech.praxis.hq@gmail.com), hospedagem do site (Cloudflare Pages, Netlify ou a própria VPS).

## Não verificado
Nada foi implementado. A referência foi lida (estrutura, README e configuração), não renderizada nem medida ainda.
