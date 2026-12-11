# Relatório: front do candidato x referência (praxis.rh Admissão · Candidato)

Uma linha por tela. Fonte: `frontend/design/referencia-2026-12-10/praxis.rh Admissão · Candidato.dc.html`.

| Tela | Situação | Pendências |
|---|---|---|
| 01 Link inválido | Portada: recuo do corpo centrado igual ao da referência (32/28/80). | Título é h1 (a referência usa h2); visual igual. |
| 02 Abertura | Portada: carregando com três pontos só em CSS (sem relógio) e erro com sinal cortado em `prax-tela-estado`. Texto do erro de abertura trocado pelo da referência. | Erro usa h2 de 34 px (`tela-estado`), a referência usa 32 px. |
| 03 Topo | Portada o topo: margens laterais de 24 px, iguais às do corpo da referência. Etapas e variações de prazo não portadas: são explicação do canvas, sem estado no app linear. | Decisão sua: quer o bloco de etapas? Hoje não existe estado para ele. |
| 04 Dados | Portada: campos bloqueados enquanto salva (readonly, fundo cinza) e texto de data futura da referência. Não portados: estado "Salvo" e banner "Fechada", porque o app segue direto para documentos ao salvar e vai para a tela 06 no 409 (fluxo linear). | Decisão sua: manter o fluxo linear? |
| 05 Documentos | Portada: "Enviar" abre Câmera, Galeria e Arquivos (campo real dentro de cada rótulo, com foco visível), ícones câmera/imagem/arquivo e cartão com contorno quando aberto. | Não portados: nome do arquivo e barra de progresso (a API não devolve nome nem progresso); só o texto "Enviando…". |
| 06 Fechada | Portada: sem faixa preta e conteúdo centrado com o recuo da referência (antes a faixa aparecia quando a admissão já estava carregada). | Nenhuma; texto e ícone já batiam. |
| 07 Confirmação | Portada: resumo dos obrigatórios com situação real da API, texto da referência e botão "Ver meus documentos" desativado (sem rota de volta no fluxo linear). | Título em 34 px (`tela-estado`), a referência usa 36 px. |
