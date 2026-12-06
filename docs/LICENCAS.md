# Licencas de material de terceiros

## Lista de senhas comuns (politica de senha)

Arquivo: `backend/src/auth/senhas-comuns.txt` (uma senha por linha, minusculas, sem duplicatas, 10130 linhas).

- **Origem:** SecLists, `Passwords/Common-Credentials/10k-most-common.txt` (as 10 mil senhas mais comuns), baixado em 2026-11-05 de `https://raw.githubusercontent.com/danielmiessler/SecLists/master/Passwords/Common-Credentials/10k-most-common.txt` (10001 linhas, texto ASCII puro, conferido: sem caractere nao imprimivel, sem linha longa, sem URL nem script; uma linha e a entrada literal `&amp;`, que e so mais uma "senha" da lista original).
- **Acrescimo proprio:** ~130 senhas comuns no Brasil (times de futebol, `senha123`, `123mudar`, `deus`, `amor`, `bemvindo`, vocabulario de clinica e do produto, teclado) escritas para este projeto; nao vem de terceiros.
- **Licenca da origem:** MIT, Copyright (c) 2018 Daniel Miessler. O aviso e o texto abaixo acompanham a parte copiada.

```
MIT License

Copyright (c) 2018 Daniel Miessler

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Fontes Red Hat Display e Red Hat Text

Arquivos: `frontend/src/assets/fonts/RedHatDisplay-Variable.ttf`, `RedHatText-Variable.ttf` (TTF variável, pesos 100–900 e 300–700).

- **Origem:** repositório `google/fonts` (Google Fonts), baixadas em 2026-12-03 de `https://raw.githubusercontent.com/google/fonts/main/ofl/redhatdisplay/RedHatDisplay[wght].ttf` e `.../redhattext/RedHatText[wght].ttf`, reposicionadas como `RedHatDisplay-Variable.ttf` e `RedHatText-Variable.ttf`. Mantidas em local; sem CDN.
- **Licenca:** SIL Open Font License 1.1, Copyright 2024 The Red Hat Project Authors (`https://github.com/RedHatOfficial/RedHatFont`). Os textos integrais do aviso acompanham os arquivos em `frontend/src/assets/fonts/OFL-RedHatDisplay.txt` e `OFL-RedHatText.txt`, que também seguem junto em qualquer redistribuição das fontes.
- **Uso no projeto:** tipografia do painel (Red Hat Display 700/900 em títulos e números; Red Hat Text 400/500/700 na interface), conforme a marca Praxis. A OFL não exige nada além de manter o aviso junto das fontes; modificações nas fontes exigiriam nome diferente.
