# Grupo A — correção de fidelidade pelo ZIP original

## Fonte de verdade

`/mnt/c/Users/johnm/Downloads/Praxis dashboard referência (2).zip`.

Os arquivos dele que existem em `frontend/design/ref-dashboard/` foram comparados por SHA-256 e são idênticos. Para este grupo, as capturas obrigatórias são:

- `design_handoff_praxis_rh/screenshots/desktop-01-inicio-topo.png`
- `design_handoff_praxis_rh/screenshots/desktop-02-inicio-corpo.png`
- `design_handoff_praxis_rh/screenshots/desktop-03-pessoas-topo.png`
- `design_handoff_praxis_rh/screenshots/desktop-04-pessoas-corpo.png`
- `design_handoff_praxis_rh/screenshots/mobile-01-inicio.png`
- `design_handoff_praxis_rh/screenshots/mobile-02-pessoas.png`

## Escopo

- Moldura/marca/navegação, Início e Pessoas.
- Rotas, API, dados, regras de negócio e textos dinâmicos permanecem os atuais.
- Dados podem variar da captura; geometria, tipografia, cores, densidade, ordem e comportamento responsivo não.

## Diferenças conhecidas a corrigir

1. No celular, o hero de Início deve terminar na mesma dobra visual da referência: frases densas e sem altura excedente.
2. Pedidos em Início devem usar linhas compactas, não cartões altos arredondados.
3. Pessoas no celular deve reproduzir hero, busca, filtros e linhas compactas da captura; CTA não deve gerar uma dobra/altura extra incompatível.
4. A navegação principal visível é sempre as quatro abas do ZIP: Início, Pessoas, Ponto e Ausências. Rotas extras continuam acessíveis pelo menu do avatar, inclusive quando a largura desktop é equivalente à captura-base.
5. Desktop deve respeitar o enquadramento editorial do ZIP em larguras de referência, sem compactar a pílula com módulos extras.

## Regras

- Editar apenas `frontend/src/app/compartilhado/moldura/`, `frontend/src/app/funcionalidades/inicio/`, `frontend/src/app/funcionalidades/pessoas/` e E2E diretamente afetado.
- Sem `template:` ou `styles:` inline, sem alterar backend, contratos HTTP ou rotas.
- Alvos de toque mínimos de 44 px no celular.
- Usar os tokens e fontes Praxis existentes; não inserir imagens do ZIP na aplicação.

## Aceite

1. Capturas reais em 390×844 e desktop comparadas às seis capturas do ZIP.
2. Build, ESLint, Prettier e `git diff --check` passam.
3. Specs afetadas passam com Node 22.
4. E2E real de Início/Pessoas passa em desktop e celular.
