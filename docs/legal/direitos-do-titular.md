> **RASCUNHO para revisão do advogado; não publicar sem revisão.** Data de referência: 2026-12-19. Referências à LGPD (Lei 13.709/2018): NAO verificado: conferir texto da lei.

# Direitos do titular: procedimento

Procedimento para atender pedidos de titulares (art. 18 da LGPD, NAO verificado: conferir texto da lei). Vale para o praxis.rh como controlador (dados da conta) e como operador (dados de candidatos e colaboradores, a pedido da empresa cliente).

## 1. Quem recebe o pedido

- **Dados de candidato ou colaborador:** o titular pede à empresa cliente (controladora). A empresa pode pedir ajuda ao praxis.rh pelo canal de suporte.
- **Dados da conta (usuário do cliente) e do site:** o titular pede ao praxis.rh pelo canal do encarregado (tech.praxis.hq@gmail.com; encarregado: o dono, no piloto; nome a preencher, ver politica-de-privacidade.md).
- **Pedido recebido pelo praxis.rh de um titular que não é dele:** encaminhar à empresa cliente em até [PROPOSTA: 2 dias úteis] e avisar o titular para quem ele deve falar.

## 2. Passos (quando o praxis.rh recebe o pedido da empresa)

1. Registrar o pedido: data, tipo (acesso, correção, eliminação, portabilidade, informação, revogação), canal e quem pediu. Guardar esse registro separado dos dados do titular.
2. Confirmar a identidade de quem pede, sem pedir documento além do necessário. Pedido de empresa cliente vem do administrador da conta.
3. Localizar os dados (seção 3).
4. Responder dentro do prazo (seção 4).
5. Registrar o que foi feito e a data.

## 3. Como localizar os dados de uma pessoa no sistema

Consultas reais no backend (caminhos verificados no código):

| O que procurar | Onde | Observação |
|---|---|---|
| Pessoa por nome | POST /pessoas/buscar (backend/src/pessoas/pessoas.controller.ts, linha 65) | Busca **só por nome**, não por CPF: o service lê as 500 pessoas mais recentes, decifra o nome e filtra, devolvendo até 50 (pessoas.service.ts:33-34, 193-210). Pessoa mais antiga que as 500 mais recentes da conta pode não aparecer: lacuna para atender titular |
| Ficha completa da pessoa | GET /pessoas/:id (pessoas.controller.ts, linha 124) | Dados decifrados |
| Painel da pessoa (panorama) | GET /pessoas/:id/panorama (linha 109) | Vínculos, documentos e pendências |
| Histórico do vínculo | GET /vinculos/:id/historico (backend/src/pessoas/vinculos.controller.ts, linha 49; o controller é "vinculos", não "pessoas") | Alterações de cargo, área e gestor. O id é do vínculo, não da pessoa |
| Admissão e documentos | GET /admissoes/:id (admissoes.controller.ts, linha 114); GET /admissoes/:id/documentos/:docId/arquivo (linha 178); POST /admissoes/:id/exportar (linha 195, CSV) | Rotas conferidas nos controllers |
| Folha, holerite e saúde ocupacional | backend/src/folha, backend/src/dp | Consultar por vínculo |
| E-mails enviados | GET /mensagens (mensageria/mensagens.controller.ts, linha 15; só ADMIN) | Lista as 200 mensagens mais recentes da conta; o destinatário aparece mascarado (mensagens.service.ts:238-262). Consulta por titular específico: NAO verificado |
| Trilha de ações | Auditoria (por escritorioId e usuarioId) | Não contém conteúdo; só ações |

Sem rota única de "todos os dados de uma pessoa". A localização é manual, com as consultas acima, até existir rota dedicada. Isso é uma lacuna (ver seção 6).

## 4. Prazo e formato

- Confirmação de existência e acesso: [PROPOSTA: 15 dias]. Valor de partida a validar com advogado.
- Correção: [PROPOSTA: 15 dias].
- Eliminação: [PROPOSTA: 15 dias], sujeita ao que a lei obriga a guardar.
- Portabilidade: formato estruturado. Hoje o formato disponível é o CSV de admissão (exportacao/csv-admissao.ts) e as telas. NAO verificado: exportação completa.

## 5. Passo a passo por tipo de pedido

**Acesso:** localizar (seção 3), gerar cópia legível, enviar por canal seguro (não por e-mail sem senha), registrar.

**Correção:** o administrador da empresa corrige pela tela (PATCH /pessoas/:id) ou pelo vínculo (PATCH de vinculos.controller.ts). Registrar o antes e o depois sem gravar o valor no registro.

**Eliminação:** não há rotina ainda (ver retencao-e-eliminacao.md). Hoje a eliminação é manual e precisa de decisão do dono. Avisar o titular que o pedido foi recebido e em que prazo será atendido. Registrar o que foi apagado e o que foi mantido por obrigação legal.

**Portabilidade:** mesma coleta do acesso, em formato estruturado.

**Revogação de consentimento:** só quando o consentimento for a base legal. Para candidato, a base costuma ser outra (ver inventario-de-dados.md). Revisar com advogado.

**Revisão de decisão automatizada:** NAO verificado: o sistema não toma decisão automatizada de admissão ou demissão. Confirmar antes de responder.

## 6. Lacunas conhecidas

- Não há rota para eliminar dados de pessoa, nem para exportar todos os dados de uma pessoa (inventario-de-dados.md, Achado 2).
- Não há registro dedicado de pedidos de titular no sistema.

## 7. Modelo de resposta ao titular

> Olá, [nome].
>
> Recebemos seu pedido de [acesso / correção / eliminação / portabilidade] em [data], com o protocolo [número].
>
> [Acesso]: segue em anexo [ou: acesse em ...] a cópia dos seus dados que estão no sistema.
> [Correção]: os dados foram corrigidos em [data]: [campo].
> [Eliminação]: seus dados foram apagados em [data], exceto [o que a lei obriga a guardar, pelo prazo de X]. [Ou: seu pedido está em análise e respondemos até [data].]
>
> Dúvidas: [canal da empresa] ou tech.praxis.hq@gmail.com.
>
> [Empresa cliente], controladora dos seus dados, com o praxis.rh como operador.

## Decisões pendentes do dono

- DECIDIDO (dono, 2026-12-19): o encarregado é o próprio dono, no piloto, com o canal tech.praxis.hq@gmail.com. Falta o nome completo que vai aparecer no documento: [NOME DO ENCARREGADO: A PREENCHER].
- DECISAO PENDENTE DO DONO: prazos de resposta (seção 4), com advogado.
- DECISAO PENDENTE DO DONO: quem atende o pedido na equipe (quem é o responsável operacional).
