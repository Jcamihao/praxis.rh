# Landing Praxis RH (Angular 20, prerenderizada)

## Links dos formulários (Google Forms)

A landing não coleta dados. Os botões "Abrir formulário" (`/contratar`) e "Quero ser avisado" (seção Em breve) abrem um Google Forms em nova aba. Os CTAs "Testar grátis por 14 dias" (navbar, topo e chamada final) usam o link `testeGratis`. Texto trocado para Testar grátis por 14 dias em 2026-12-14 por decisão do dono.

Preencha os 2 links em `src/environments/environment.ts` (produção), chave `linksFormularios`:

- `testeGratis`: formulário do teste grátis de 14 dias (serve também para contratar).
- `aviso`: formulário "Aviso dos módulos em breve" (Folha e DP).

Formato aceito: `https://forms.gle/<id>` ou `https://docs.google.com/forms/...`.

**O build de produção (`ng build`) falha** com "Link do Google Forms inválido ou ainda placeholder" enquanto algum link tiver `SEU_ID` ou outro formato. O desenvolvimento (`environment.development.ts`, `ng serve`) aceita placeholders.

Harness visual: veja `e2e/visual/LEIA-ME.md`.
