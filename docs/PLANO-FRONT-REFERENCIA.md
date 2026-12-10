# Plano: front idêntico à referência do dono

Data: 2026-12-10. Branch: feat/front-p0-base (base: develop 344c02b).
Pedido do dono: aplicar EXATAMENTE IGUAL a referência (frontend/design/referencia-2026-12-10) e integrar ao backend.
Fonte única da verdade: "praxis.rh Protótipo completo.dc.html" (casco) + os .dc.html que ele carrega (telas ?tela=...).

## Fases (uma branch por fase, merge só com "sim" do dono)
- P0 Base: moldura (pílula Início, Admissões, Cadastros, Tempo, Folha, Lembretes; menu do perfil; barra inferior celular), tokens conferidos, harness de comparação visual.
- P1 Telas existentes: Início, Pessoas, Nova pessoa, Pessoa, Visão geral, Admissões, Nova admissão, Detalhe, Empresas, Ponto, Mês, Jornada, Banco, Feriados, Ausências, Novo pedido, Lembretes, Configurações, Modelo, Sem acesso, Login.
- P2 Folha: F1 Competências, F2 Competência, F3 Linhas, F4 Holerite, F5 Mestre, F6 Convenções, F7 13º, F8 Rescisão, F9 Custos, F10 Exportação. Ligar a /folha/*.
- P3 Candidato: 7 telas no celular.

## Método "exatamente igual"
1. Copiar markup e estilos da referência; sem reinterpretar.
2. Harness: frontend/e2e/visual. Captura a referência (servida de frontend/design/referencia-2026-12-10, ?tela=) e a tela do app no mesmo viewport (desktop 1440x900 e celular 390x844), com os dados do protótipo semeados; compara com limite de pixels diferentes. Relatório por tela.
3. A faixa preta de controles do protótipo (F1…, Tela/Estado) é revisão, não entra no produto e é escondida nas capturas.
4. Limite honesto: igualdade só com os mesmos dados; texto real pode diferir.

## Lacunas de back
- GET /folha/competencias/:id/linhas só tem vinculoId; falta pessoa { nome, cargo } (decisão do dono: sim, acrescentar).
- Botões do protótipo sem rota no back: ficam desabilitados e listados em docs/RELATORIO-FRONT-REFERENCIA.md.
