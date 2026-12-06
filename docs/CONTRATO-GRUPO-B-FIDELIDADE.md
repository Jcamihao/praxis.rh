# Grupo B — fidelidade do dashboard

## Escopo

O Grupo B cobre as telas autenticadas de **Lembretes**, **Ausências** e **Ponto**. A fonte de verdade para Ponto e Ausências é `/mnt/c/Users/johnm/Downloads/Praxis dashboard referência (2).zip`, cujos arquivos existem idênticos em `frontend/design/ref-dashboard/design_handoff_praxis_rh/`. `praxis.rh Rodada 3.dc.html` só complementa Lembretes e subfluxos que não aparecem no ZIP. Nada muda contratos HTTP, rotas ou regras de negócio existentes.

## Rotas preservadas

- `/lembretes`
- `/ausencias`
- `/ponto`
- `/ponto/:vinculoId` e suas abas atuais

## Regras de implementação

- Preservar os services, use cases, estados de carregamento/erro/vazio, textos funcionais e interações atuais.
- Não criar chamadas HTTP nem alterar backend.
- Não usar `template:` ou `styles:` inline em componentes.
- Desktop: hero preto editorial, títulos `Red Hat Display` pesados com ponto azul, conteúdo em seções numeradas.
- Celular: margem de 20 px, leitura vertical, alvos de toque mínimos de 44 px e barra inferior de quatro abas já definida para o Grupo A.
- Pastéis apenas para estado, tags, avatares e avisos; não usar cartões genéricos como base da tela.
- Lembretes continua acessível pelo menu do avatar no celular; Ponto e Ausências continuam nas abas inferiores.

## Critérios de aceite

1. Cada rota mantém o fluxo atual funcional.
2. Estrutura, tipografia, espaçamento e responsividade seguem o ZIP: `desktop-05/06-ponto`, `desktop-07/08-ausencias`, `mobile-03-ponto` e `mobile-04-ausencias`.
3. Build, ESLint, Prettier e `git diff --check` passam.
4. Specs afetadas passam em Node 22, usando `npx --yes node@22.20.0 node_modules/@angular/cli/bin/ng.js test --watch=false`.
5. E2E real dos fluxos afetados passa em desktop e celular quando a pilha local estiver disponível.

## Limites conhecidos

- Leitor de tela, Safari/Firefox e aparelho físico ficam fora desta fase.
- Decisões de produto já listadas em `docs/HANDOFF.md` continuam abertas; a fidelidade visual não as redefine.
- Lembretes não tem captura no ZIP; sua referência direta permanece Rodada 3.

## Correções obrigatórias do ciclo atual

1. Ponto mobile: cada pendência deve ser uma linha compacta com avatar, informação e ações na composição do ZIP; não uma pilha vertical longa.
2. Ausências mobile: hero com subtítulo editorial e três estatísticas; pedidos em linhas compactas, sem CTA/altura incompatíveis com a captura.
3. Desktop: não alterar lógica ou dados dinâmicos, mas manter a geometria do hero e das seções editoriais observada nas quatro capturas do ZIP.
