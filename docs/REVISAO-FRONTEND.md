# Revisão de telas do front e acessibilidade (2026-12-04)

Escopo: telas do front Angular (Tasks 3 a 9) comparadas com o design `frontend/design/praxis.rh Admissão · Painel.dc.html`.
Fonte: capturas 1440x900 em `/tmp/claude-1000/s/592239005753/scratchpad/capturas/` (`app/` e `design/`, nomes iguais dos dois lados) e SCSS/tokens do repositório. Nada foi inventado: o que não tem captura de referência está marcado como "sem referência".

Conferido por: agente principal (capturas lidas e comparadas em 2026-12-04).

## Tela por tela

### Login
- Igual: campos e-mail e senha, botão Entrar, marca praxis.rh.
- Diferente: design usa painel dividido (preto com manchete à esquerda, formulário à direita). App usa cartão branco centralizado sobre fundo preto. Motivo: o app implementa só o cartão; o painel dividido não existe no SCSS do app.

### Lista de admissões (itens, vazia)
- Igual: cabeçalho preto com título, botão "Nova admissão", indicadores, filtros por status, busca, tabela com pessoa, empresa, início, status, pendentes e para conferir.
- Diferente: título do design "Admissões." com subtítulo de contagem ("12 admissões em 6 empresas"); app não tem essa linha. Filtros do design são abas com contagem; app usa pílulas sem contagem. Indicadores do app dizem "nesta página" porque o front só conta a página carregada. Design mostra "atrasada há X dias" e avatar; app não tem esses dados.
- Status: forma + texto nos dois lados (anel, disco, quadrado, quadrado duplo, traço). Conferido nas capturas.
- Vazia (app): "Nenhuma admissão ainda. Crie a primeira." com botão. Sem referência no design (estado vazio não foi capturado do design).

### Nova admissão
- Igual: campos empresa, pessoa, cargo, data de início, botões Criar e Cancelar.
- Diferente: design organiza em três seções numeradas (01 Empresa, 02 Pessoa, 03 Cargo e início) em duas colunas. App usa um formulário único centralizado. Motivo: decisão de layout do app, não há regra de negócio envolvida.
- Estado "Link criado" (app): cartão com link, aviso de que o link aparece só uma vez e botão Copiar link. Sem referência no design.

### Detalhe da admissão (em conferência)
- Igual: cabeçalho preto com nome, empresa e cargo, status, lista de documentos com Ver arquivo, Marcar ilegível e Aprovar.
- Diferente: design põe "Cancelar admissão" e "Gerar novo link" no topo, à direita. App põe as duas ações no rodapé da página. App tem a seção "Dados da pessoa" embaixo; design não mostra. Texto do status: app "Enviado, para conferir", design "Para conferir".
- Motivo das ações: não há regra; é diferença de layout a decidir (ver REVISAR).

### Detalhe (completa) e diálogo de exportação
- App: aviso "Admissão completa. Falta exportar." com botão Exportar CSV; diálogo com aviso de CPF, RG e endereço em texto aberto, nome do arquivo, Voltar e Baixar CSV. Sem referência no design (estados COMPLETA e diálogo não foram capturados do design).
- Exportada: aviso "Admissão fechada." e status Exportada. Sem referência no design.

### Empresas
- App capturado (lista vazia e com empresa). Comparação visual detalhada com o design NÃO foi feita nesta rodada.

### Modelo de documentos (ADMIN e ANALISTA)
- Igual: cabeçalho preto com nome da empresa e CNPJ, aviso "A mudança vale só para admissões novas.", lista numerada, Remover, Adicionar, Salvar modelo.
- Diferente: design usa chave (toggle) para Obrigatório; app usa caixa de seleção. Design mostra ícone de lixeira; app mostra o texto Remover. App mostra contador "3 de 20" e a mensagem "Modelo salvo.".
- ANALISTA: capturado sem botões de salvar e adicionar. Comparação com o design não feita nesta rodada.
- Limite: 21º item bloqueado com "O modelo aceita no máximo 20 itens." (capturado).

## Acessibilidade

Verificado por leitura de código e capturas:
- Mensagens de estado com papel de leitura: `role="status"` para avisos e `role="alert"` para erros (ex.: `tela-detalhe-admissao.html`, `dialogo-exportacao.html`, `tela-nova-admissao.html`).
- Campos com rótulo visível ou `aria-label`; busca com nome acessível "Buscar por nome da pessoa ou da empresa". Os testes e2e localizam campos pelo rótulo.
- Status não depende só de cor: forma e texto juntos.
- Foco visível: `styles.scss` define `outline: 2px solid var(--prax-azul)` para foco.

Contraste AA dos pares principais (tokens de `src/styles/tokens/tokens.css` e `design/tokens/colors.css`, cálculo WCAG):

| Par | Razão | Limite | Situação |
|---|---|---|---|
| texto preto / fundo da página | 17.86:1 | 4.5:1 | ok |
| texto cinza secundário / fundo | 6.73:1 | 4.5:1 | ok |
| texto cinza secundário / branco | 7.41:1 | 4.5:1 | ok |
| texto branco / hero preto | 19.67:1 | 4.5:1 | ok |
| azul / hero preto (indicadores, destaque) | 8.72:1 | 4.5:1 | ok |
| texto preto / botão azul | 8.72:1 | 4.5:1 | ok |
| placeholder #8a8a8f / branco | 3.44:1 | 4.5:1 | ABAIXO (placeholder) |
| azul como texto / branco | 2.26:1 | 4.5:1 | ABAIXO: não usar azul em texto pequeno sobre branco |
| anel de foco azul / fundo da página | 2.05:1 | 3:1 (componente de interface) | ABAIXO: foco pouco visível sobre cinza claro |

Riscos de acessibilidade achados:
1. Anel de foco azul sobre fundo claro tem 2.05:1. Sugestão: foco com contorno preto ou azul mais escuro nas superfícies claras. Não corrigido (decisão de cor do dono).
2. Placeholder com 3.44:1. Placeholder não é texto obrigatório, mas o rótulo tem que continuar visível.

## NÃO verificado
- Auditoria automática de acessibilidade (axe ou similar): não rodei.
- Navegação completa só com teclado e leitor de tela: não testado de ponta a ponta. O e2e usa cliques e campos, não fluxo de teclado.
- Navegadores além do Chromium e telas em celular: não testados.
- Comparação visual detalhada de Empresas (lista e formulário) e do modelo para ANALISTA com o design.
- Estados carregando, erro e vazio do design: capturados, mas não comparados com as telas do app.
- Conteúdo do CSV exportado: só confirmei o download.

## REVISAR (decisão do dono)
1. Layout do detalhe: ações no topo (design) ou no rodapé (app)?
2. Login: painel dividido do design ou cartão atual?
3. Cor do anel de foco sobre fundo claro (contraste 2.05:1).
4. Indicadores da lista: manter "nesta página" ou buscar contagem global no backend?
