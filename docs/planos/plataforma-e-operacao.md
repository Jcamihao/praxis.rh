# Plataforma e operação

Detalhe: `docs/APP.md`, `docs/HANDOFF.md` (deploy), `docs/superpowers/specs/2026-12-07-mensageria-backend-design.md`, plano `2026-12-09-mensageria.md`.

## Pronto
- Mensageria M1 a M3 (fila cifrada, Resend, aviso diário de vencidos) e e-mails HTML com a identidade da Praxis.
- Landing, rotas sem `/app`, deploy até a **v0.5.6** na VPS (autorizado pelo dono).

## Aberto
- Token do Resend na VPS (envio real de e-mail).
- Credencial `read:packages` do GHCR (hoje as imagens são construídas na VPS).
- Teste de restauração do backup.
- `npm audit`: 7 altos.
- Conversa de segurança (túneis Cloudflare, proteção da API).
- e2e com banco e `docker build` real das imagens novas: não verificados.
- Orçamento CSS do front acima do limite (bundle inicial 503,61 kB contra 500 kB).
