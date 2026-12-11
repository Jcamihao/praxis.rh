# UI kit · praxis.rh painel (desktop)

Recriação das telas aprovadas em `praxis.rh Dashboard.dc.html` (Início C, Pessoas C) e `praxis.rh Admissão · Painel.dc.html` (Admissões, Detalhe), feita com os componentes do sistema.

- `index.html`: navegação clicável Início → Pessoas → Admissões → Detalhe, com menu do avatar, filtros, aprovar/ilegível, diálogo de exportação e toast.
- `Inicio.jsx`, `Pessoas.jsx`, `Admissoes.jsx`, `Detalhe.jsx`: uma tela por arquivo (registradas em `window`).
- `data.js`: dados fictícios.

As telas originais (.dc.html na raiz) continuam sendo a referência completa de estados (vazio, carregando, erro, 409, 429).
