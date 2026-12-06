# Contrato: fidelidade de Admissões (2026-12-05)

## Objetivo

Recriar com alta fidelidade as telas Angular de **Lista de admissões**, **Nova admissão** e **Detalhe da admissão** a partir de `frontend/design/ref-dashboard/praxis.rh Admissão · Painel.dc.html`, direção C · Editorial. O protótipo é referência visual e de interação; não pode ser copiado como código de produção.

## Escopo de arquivos

- `frontend/src/app/funcionalidades/admissoes/apresentacao/tela-lista-admissoes/`
- `frontend/src/app/funcionalidades/admissoes/apresentacao/tela-nova-admissao/`
- `frontend/src/app/funcionalidades/admissoes/apresentacao/tela-detalhe-admissao/`
- Specs dessas três telas e o e2e existente, somente se a asserção visual ou de interação precisar acompanhar o comportamento já contratado.

Não alterar backend, contratos HTTP, domínio, rotas, guarda, sessão, navegação global, Empresas, Modelo ou Candidato nesta fatia.

## Contrato funcional que não muda

| Tela | Rota | Dados e ações preservados |
| --- | --- | --- |
| Lista | `/admissoes` | busca, filtro, paginação, indicadores, abrir detalhe e criar admissão |
| Nova | `/admissoes/nova` | escolher empresa, criar pessoa, preencher cargo/data, salvar e receber o link |
| Detalhe | `/admissoes/:id` | ler admissão, copiar/gerar link, cancelar, aprovar/ilegível documento e exportar |

Os textos exigidos por testes e pelo contrato de API permanecem. Não trocar `Salvar admissão` por `Criar admissão` nesta fatia. Não criar chamadas extras para contagem de filtros.

## Regras visuais obrigatórias

1. Hero preto contínuo com título Display 900, ponto azul, subtítulo, ação azul com texto preto e divisória escura.
2. Corpo `#F4F4F2`, container máximo de 1360 px e seções editoriais: número/título numa coluna de 220 px, conteúdo à direita, divisória `#DEDEDA`.
3. Cartões brancos de raio 20, sem sombra/borda; campos raio 12; botões e buscas em pílula; somente menu/toast podem ter sombra.
4. Desktop usa tabela/lista editorial legível. Celular usa cartões/linhas empilhadas, margem 20 px e alvos mínimos de 44 px, sem rolagem horizontal da página.
5. Estados (carregando, vazio, erro, sem dados e desabilitado) seguem o mesmo sistema visual e mantêm `role`, foco e mensagens existentes.
6. Status continuam ter forma e texto. Azul nunca vira texto corrido sobre fundo claro.

## Critérios de aceite

- Sem templates ou estilos inline novos.
- Rotas, payloads, respostas e mensagens funcionais inalterados.
- Unitários das telas tocadas, lint, Prettier e build verdes.
- E2E existente de analista nas variantes desktop e celular verde contra API real.
- Capturas desktop 1440×900 e mobile 390×844 comparadas com a referência antes da conclusão.

## Decisões registradas

- A referência visual prevalece em espaçamento, tipografia, raios, cores e hierarquia.
- Diferenças que exigiriam nova API (por exemplo, contagem por status) continuam fora desta fatia.
- O redesenho não absorve a correção global da barra móvel; ela é uma fatia independente já identificada na auditoria.
