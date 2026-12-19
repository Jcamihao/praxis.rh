# Plataforma e operação

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Detalhe: `docs/APP.md`, `docs/HANDOFF.md` (deploy), spec `2026-12-07-mensageria-backend-design.md`.

**Pronto:** mensageria M1 a M3 (fila cifrada, Resend, aviso diário de vencidos) e e-mails HTML com a identidade da Praxis; e-mail de contato real (`tech.praxis.hq@gmail.com`) no rodapé (só na develop); landing e rotas sem `/app`; deploy do backend até a v0.5.6 e do front/landing até a v0.5.9 (autorizado pelo dono); favicon "r." do brandbook v4; site institucional `praxis.site` no ar em praxishq.com.br (repo próprio, API de contato com Resend, 49 testes).

**Aberto:** credencial `read:packages` do GHCR (hoje as imagens são construídas na VPS); teste de restauração do backup; `npm audit` (7 altos); conversa de segurança (túneis Cloudflare, proteção da API); e2e com banco e `docker build` real das imagens novas; orçamento CSS do front (bundle inicial 521,52 kB contra 500 kB; `tela-configuracoes.scss` 9,53 kB contra 8 kB); próxima release de backend (a develop tem 3a, 3b, 3c, conectores e e-mail do rodapé não implantados; só a pedido explícito).

**NÃO verificado:** envio real de e-mail do convite pelo Resend do praxis.rh (a chave existe na VPS e foi usada pelo site); layout do e-mail no Gmail e no celular; favicon no navegador.
