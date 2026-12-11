# Relatório do front contra a referência: Folha (P2)

Data: 2026-12-10. Branch: feat/front-p2-folha (sem push). Brief: `.superpowers/sdd/front-p2/brief.md`.

## Entregue nesta rodada

- F1 Competências (`/folha`), F2 Competência do mês (`/folha/competencias/:id`), F3 Linhas com holerite em PDF (`/folha/competencias/:id/linhas`). Rotas sob o guard `exigeModulo('FOLHA')`.
- Porta `RepositorioFolha` com adaptador HTTP (`/folha/*` já existe no proxy e no servidor de e2e).
- Dinheiro em centavos no domínio; formato `R$ 1.234,56` só na apresentação.
- Lacuna do GET de linhas (sem nome/cargo): resolvida em `aplicacao/pessoas-da-folha.ts`, uma única classe, pela rota de Pessoas.
- F5 Folha da pessoa: aba "Folha" da ficha de Pessoa (`/pessoas/:id`). Mestre por vínculo (`GET/PUT /folha/mestres/:vinculoId`): CBO, sindicato, salário com vigência ("Registrar salário"), parâmetros, pensão, dados bancários, convenção, VT e benefício. Salvar troca a tela pelo mestre devolvido (recibo).
- F6 Convenções (`/folha/convencoes?empresaClienteId=`): vigentes, nova convenção (POST) e encerramento pela data fim (PUT, parâmetros mantidos). Cada escrita troca a linha pelo recibo. Erro de regra (422) mostra a frase do backend.
- F7 13º salário (`/folha/decimo-terceiro?empresaClienteId=&ano=`): progressão por pessoa (avos, valor, pendências, erro) e lançamento da 1ª e 2ª parcela por linha, com o recibo na tela. Parcela não toca competência.
- F8 Rescisão (`/folha/rescisao?empresaClienteId=`): simular sem gravar e gravar o cálculo (verbas, líquido, multa de 40% do FGTS informativa). Não desliga a pessoa: continua em Pessoas.
- F9 Custos (`/folha/custos?empresaClienteId=&ano=`): totais do ano (proventos, deduções, líquido) e encargos (FGTS 8%, CPP 20%, RAT; Simples mostra CPP e RAT zerados). Só leitura, não é guia de recolhimento.
- F10 Exportação (botão Exportar na competência fechada): JSON completo e CSV resumo por POST /folha/exportacao. Aviso de guarda no modal antes do download. Limite (429) mostra a espera.

## Não feito ou desabilitado (tela, elemento, motivo)

| Tela | Elemento | Motivo |
|---|---|---|
| F1 | Botão "Nova competência" do cabeçalho e modal | Não implementado nesta rodada. A criação é pela linha do mês. |
| F2 | Lista de pendências por pessoa (férias, faltas, afastamento) e "Confirmar" | Sem GET de consolidações no backend. Pendências aparecem só como bloqueio do cálculo (422). |
| F2 | Avisos da consolidação | Sem GET. O POST devolve `avisos`, mas não é lido após recarregar. |
| F2 | "Lançar adiantamento" | Backend suporta (POST adiantamentos). Não feito nesta rodada. |
| F2 | "Reabrir" (motivo 10 a 500) | Backend suporta. Não feito nesta rodada. |
| F2/F3 | "Exportar" | Tela F10, fora do escopo. |
| Todas | Ícones "download", "hand-coins", "calendar-range" | Não existem no conjunto `NomeIcone` do app. Botão sai sem ícone. |
| F4 Holerite | "CBO" e "FGTS do mês" | Sem campo no holerite do backend (CONTRATO-FOLHA 10-H). Não exibidos. |
| F6 | "Escolher arquivo" e "Texto da convenção" | Sem rota de upload nesta tela. Botão desabilitado. |
| F6 | Entrada no menu Folha | Não adicionado na moldura (fora do escopo). Acesso pela URL. |
| F5 | "Adicionar dependente" | Sem formulário de dependente nesta rodada. Botão desabilitado. Lista mostra só os ativos (CPF mascarado). |
| F7 | Pill "Lançada" depois de recarregar a tela | Sem GET de parcelas no backend. O estado vale só na sessão (recibo). Repetir dá 409 com a mensagem do backend. |
| F7 | Item "13º salário" no menu Folha | Moldura não é desta rodada. Acesso pela URL. |
| F8 | Tipo "Acordo" | Backend responde 422 (aguarda definição do contador). Botão desabilitado. |
| F9 | Seção "Por mês" (barras de proventos por competência) | Backend não devolve valor por mês. Seção não montada. |
| F10 | Limite de 3 downloads da referência | Não existe no contrato. O limite real é o 429 do backend. |

## Verificação

| Item | Resultado |
|---|---|
| Specs (vitest, um arquivo por vez) | 18 verdes: domínio 10, adaptador HTTP 4, casos de uso de linhas 1, serviço de F1 3 |
| Domínio em TZ=UTC, America/Sao_Paulo, Asia/Tokyo | 10/10 em cada |
| Mutantes no domínio (`dominio/folha.spec.ts`) | M1 sinal negativo removido: morto. M2 etapa FECHADA/CALCULADA trocada: morto. M3 fuso de São Paulo removido: morto. Sobreviventes: 0. |
| `ng build` | Ok (só avisos de orçamento de SCSS que já existiam em outras telas) |
| ESLint e Prettier nos arquivos da Folha | Limpos |
| `tsc` do app | Limpo |

## NÃO verificado

- Harness visual (`e2e/visual`): não rodado. Exige backend com Postgres e semente de folha. Sem ela o harness mede tela de erro, não igualdade. Percentuais de diferença: nenhum.
- e2e Playwright das telas F1 a F3: não rodado (mesmo motivo).
- Specs de tela F2 e F3 (serviços e componentes): não escritos. Essas telas têm só build e lint.
- Mutantes na camada de aplicação e HTTP: não feitos.

## Dúvidas de produto (decidi pelo brief, confirmar)

- Trailer do commit: o brief pede Claude Sonnet 5.5. Usei Claude Haiku 5.5, que é o agente que executou.
- Sinal de "Líquido negativo" na F2 vem da leitura das linhas (pré-checagem). O backend também bloqueia o fechamento com 422.
