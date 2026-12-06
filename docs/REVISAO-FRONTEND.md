# Revisão de telas do front e acessibilidade (2026-12-04, após Task 10)

Escopo: telas do front Angular comparadas com o design `frontend/design/praxis.rh Admissão · Painel.dc.html` (variante C · Editorial e modo Admin).
Capturas do design (variante C): `/tmp/claude-1000/s/592239005753/scratchpad/capturas/design-C/`.
Capturas do app depois da Task 10: `/tmp/claude-1000/s/592239005753/scratchpad/capturas2/app/` (18 PNG, mesmos nomes da rodada anterior em `capturas/app/`).
Conferido por: agente principal, em 2026-12-04, lendo as capturas e rodando os testes (números em `docs/HANDOFF.md`).

## Defeitos reais corrigidos nesta rodada
- Tipos de documento: código do contrato vira rótulo humano (`RG_CNH` = "RG ou CNH", `COMPROVANTE_RESIDENCIA` = "Comprovante de residência"). Código desconhecido mostra primeira letra maiúscula.
- Data única dd/mm/aaaa no fuso America/Sao_Paulo (lista, detalhe, modelo, exportação). Testes em UTC, America/Sao_Paulo e Asia/Tokyo.
- Máscaras só de exibição: CPF 000.000.000-00, telefone (00) 00000-0000 ou (00) 0000-0000. RG como veio.
- Plurais: "1 link gerado" / "N links gerados", "1 admissão" / "N admissões", "1 empresa-cliente" / "N empresas-clientes".
- Nova admissão: aviso de data inválida não aparece mais antes de tentar salvar (commit af7a8fa).
- Logo do login: ".rh" saiu do azul sobre fundo claro (commit 2b3df7a).

## Tela por tela

### Login
- Igual: tela dividida. Painel preto com a frase do design e os quatro passos; formulário à direita com botão azul e texto preto.
- Campos e rótulos (E-mail, Senha) mantidos como estão.

### Lista de admissões
- Igual: hero preto com "Admissões." e ponto azul, subtítulo com contagem, botão "Nova admissão", números grandes, busca, tabela com "Pessoa e cargo", empresa, início, status, pendentes e para conferir, paginação.
- Diferente: filtros continuam pílulas, não abas sublinhadas com contagem. Motivo: GET /admissoes devolve só o total do filtro atual; contagem por status exigiria chamadas extras. Os números grandes dizem "nesta página", porque só a página carregada é conhecida.
- Não verificado nesta rodada: diferenças finas de linha (avatar, "atrasada há X dias") contra o design.

### Nova admissão
- Igual: topo preto com "Nova admissão." e subtítulo; seções numeradas 01 Empresa, 02 Pessoa, 03 Cargo e início; botão Salvar admissão.
- Diferente: texto do botão "Salvar admissão" mantido (o e2e localiza por ele). Motivo: não mudar o contrato de teste sem pedido.

### Detalhe da admissão
- Igual: topo preto com Início, Até o início, Status (pílula) e Links gerados; Cancelar admissão e Gerar novo link no topo; documentos em duas colunas com o título "01 Documentos." à esquerda; "02 Dados da pessoa." embaixo.
- Diferente: o status dos documentos mostra "Enviado, para conferir" (texto do app), o design diz "Para conferir".
- Diferente: data de envio do documento saiu do meta (decisão: formato único dd/mm/aaaa, sem hora). Ver REVISAR.

### Empresas
- Igual: topo preto com "Empresas.", subtítulo com contagem, botão Nova empresa, tabela com ação "Modelo de documentos ›" por linha.
- Diferente: a ação é um link de linha, não o nome da empresa. O nome agora é texto simples.

### Modelo de documentos (ADMIN e ANALISTA)
- Igual: topo preto com nome da empresa e CNPJ, aviso "A mudança vale só para admissões novas.", lista numerada, chave (toggle) para Obrigatório, Remover, Adicionar, contagem "3 de 20", Salvar modelo.
- Diferente: "Remover" em texto, não ícone de lixeira (decisão desta rodada, para manter o texto que o e2e e a tela já usam).

### Avatar e identidade
- Adicionado: avatar com iniciais, nome e papel no topo.
- Não adicionado: sino de notificações do design. O produto não tem notificações.

## Contraste calculado (WCAG 2.x, luminância relativa)

Tokens em `frontend/src/styles/tokens/tokens.css`: preto #0b0b0c, branco #ffffff, fundo #f4f4f2, azul #38b6ff, cinza #55555a, placeholder #6e6e73.

| Par | Razão | Exigido | Situação |
|---|---|---|---|
| Texto preto sobre fundo | 17.86:1 | 4.5:1 | ok |
| Texto cinza sobre fundo | 6.73:1 | 4.5:1 | ok |
| Texto cinza sobre branco | 7.41:1 | 4.5:1 | ok |
| Texto branco sobre preto | 19.67:1 | 4.5:1 | ok |
| Azul sobre preto (números, pontos, títulos) | 8.72:1 | 4.5:1 | ok |
| Texto preto sobre botão azul | 8.72:1 | 4.5:1 | ok |
| Placeholder sobre branco | 5.07:1 | 4.5:1 | ok |
| Placeholder sobre fundo | 4.61:1 | 4.5:1 | ok |
| Anel de foco preto sobre fundo (contorno 2px) | 17.86:1 | 3:1 | ok |
| Anel de foco branco sobre preto (sombra 4px) | 19.67:1 | 3:1 | ok |
| Azul como texto sobre branco | 2.26:1 | 4.5:1 | nenhum texto azul corrido sobre branco; regra mantida |
| Azul sobre fundo claro | 2.05:1 | 3:1 para grande | não usado em texto; só pontos decorativos (aria-hidden) |

Pontos azuis sobre claro (ponto após o título do login e do diálogo) são decorativos, com `aria-hidden`, sem conteúdo informativo.

## Acessibilidade (o que foi conferido)
- Foco visível: contorno preto de 2px com sombra branca de 4px no fundo claro; branco sobre preto no escuro (tabela acima).
- Placeholder com 4.5:1 ou mais nos dois fundos.
- Status em forma e texto, não só cor.
- Mensagens de estado com role status ou alert.

## NÃO verificado
- Auditoria automática (axe) e percurso completo só com teclado e leitor de tela.
- Navegadores além do Chromium e celular.
- Variantes B e D do design (só a C foi comparada).
- Conteúdo do CSV exportado (e2e confirma só o download).
- Estados carregando, erro e vazio do design, comparados lado a lado.
- Comparação visual de Empresas e do modelo do ANALISTA com o design.

## Lint e formatação desta rodada
- Prettier: 122 arquivos de código (ts, html, scss em src/app) sem diferença.
- Pendência anterior, não desta rodada: `src/styles/tokens/fontes.css` e a fonte `.ttf` aparecem no check do prettier (commit bb3f8f0). Não mexi.
- ESLint: arquivos .ts mudados, 0 erros. O e2e (`frontend/e2e/fluxo-analista.e2e.ts`) não está no tsconfig e dá erro de parse no eslint: pendência de antes da Task 8.

## REVISAR (decisão do dono)
1. Filtros: manter pílulas ou pedir contagem por status no backend (ajuste de contrato).
2. Data de envio do documento: voltar ao meta com hora ou manter só a data.
3. Botão "Salvar admissão" ou o texto "Criar admissão" do design.
4. Hospedagem do front em `/app/` ou na raiz.
