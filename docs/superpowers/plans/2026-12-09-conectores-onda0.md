# Conectores, Onda 0: plano de execução

- Data: 2026-12-09
- Status: **decisões D0, D1, D2, D3 e D5 aceitas pelo dono em 2026-12-09 (como recomendadas).** D4 só vale para o item 16a (aberta). Nenhum código escrito.
- Spec: `docs/superpowers/specs/2026-12-07-conectores-backend-design.md` (aprovada pelo dono em 2026-12-07), seção 3.
- Escopo: só backend. Sem tela. Sem flag nova. Sem dependência de nova task da folha.
- Regras do projeto valem em todos os itens: Clean Architecture, Clean Code, SOLID; TDD; RLS em tabela nova com GRANT por coluna; auditoria; dado sensível cifrado com AAD; revisor sonnet; mutantes; um item por branch (`feat/<nome>` a partir da develop), um dev por vez; execução leve na máquina.

## 1. Ordem e porquê

| Ordem | Item | Branch | Depende de |
|---|---|---|---|
| 1 | 17 Perfil contábil da empresa | `feat/perfil-contabil` | nada |
| 2 | 14 Alteração contratual como evento | `feat/vinculo-alteracao` | nada (cria o helper de vigência) |
| 3 | 13 Documentos que vencem | `feat/documentos-validade` | decisão D1 |
| 4 | 18 Lembretes por regra | `feat/pendencias-regra` | 13 (primeira origem) |
| 5 | 9 Estabilidade de maternidade | `feat/estabilidade-maternidade` | 14 (mesmo PATCH de vínculo), decisão D2 |
| 6 | 8a Aviso prévio como objeto | `feat/aviso-previo` | 9 (mesmo fluxo de desligamento), decisão D3 |
| 7 | 16a Formulário do candidato por perfil | `feat/form-candidato-perfil` | 17, decisão D4 |

Sequencial de propósito: 14, 9 e 8a mexem no mesmo `PATCH /vinculos/:id` (`vinculos.service.ts`), então em paralelo dão conflito. 13 e 18 compartilham o gerador de pendência. Cada item: contrato (`docs/CONTRATO-*.md` afetado), relatório de revisão, merge na develop só com "sim, pode fazer o merge" do dono.

Migrations: timestamps a partir de `20261214100000`, um por item, sempre maiores que o último da develop. A Task 10 da folha (outra sessão) usa `20261211060000`; nenhum item daqui toca `FolhaLinha` nem `competencias.*`.

## 2. Decisões do dono (D0, D1, D2, D3, D5 aceitas em 2026-12-09; D4 aberta)

- **D0. Dono do perfil contábil e do aviso (sobreposição com a Task 13 da folha).** A Task 13 do plano da folha também cria `regimeTributario`, `grauRisco` e `fap` em `EmpresaCliente` e grava `RescisaoCalculo`. Recomendo: os Conectores (17 e 8a) são donos; a Task 13 só lê e perde esses bullets. Evita duas migrations para as mesmas colunas.
- **D1. Documento que vence (13).** Hoje só existe `DocumentoEnviado`, preso à admissão. A pessoa não tem documento próprio. Recomendo: `validade` em `DocumentoEnviado`, e a consulta `/pessoas/vencendo` chega à pessoa pelo vínculo da admissão. Documento avulso da pessoa (ASO periódico, CNH) fica para um item futuro.
- **D2. Janela de estabilidade (9).** O design diz "5 meses". Recomendo contar a partir do **fim da licença-maternidade** (tipo `MATERNIDADE` em Ausências). A regra legal exata (início na confirmação da gravidez, fim 5 meses após o parto) **a validar com contador ou jurídico**; sem data de parto no sistema, o fim da licença é o único marco existente. Bypass só para justa causa, com motivo (mín. 10 caracteres) e auditoria.
- **D3. Aviso prévio (8a).** Recomendo: `AvisoPrevio` opcional no corpo do desligamento (tipo `TRABALHADO` ou `INDENIZADO`, datas, redução de 2h/dia ou 7 dias corridos); desligamento sem aviso continua válido (pedido de demissão, justa causa).
- **D4. Campos do formulário por módulo (16a).** Quais campos entram com FOLHA ativa (PIS, escolaridade, dependentes, banco/agência/conta, CBO) e a base LGPD de cada um. Proponho a lista do design; o dono confirma. Item 16a só começa depois.
- **D5. Geração de pendências (18).** Recomendo gerar **sob demanda ao listar** (sem agendador, coerente com "sem RabbitMQ"), de forma idempotente por chave natural (origem + referência). "Aceitar" cria um `Lembrete` comum; "dispensar" esconde a sugestão.

## 3. Itens

### 17. Perfil contábil da empresa
- **Modifica:** `schema.prisma` (`EmpresaCliente`: `regimeTributario` SIMPLES|OUTRO, `grauRisco` 1–3, `fap` Decimal 0,5000–2,0000, `convencaoPadraoId?`, `horasMensaisPadrao?`, `escalaPadrao?`), migration, `src/empresas/` (dto, service, controller: `PUT /empresas/:id/perfil-contabil`, perfil também em `GET /empresas/:id`), `docs/CONTRATO-EMPRESAS` ou seção no contrato de Pessoas.
- **Regras:** só ADMIN edita; auditoria com valor anterior e novo; `convencaoPadraoId` precisa ser da mesma empresa (422); jornada padrão usa o padrão de vigência do item 14 (`valor + desde até`), então a jornada entra **depois** do 14: neste item fica só regime, risco, FAP e convenção.
- **Testes:** validação de faixas, permissão (ANALISTA 403), isolamento por escritório (RLS), auditoria, convenção de outra empresa 422. Mutantes.

### 14. Alteração contratual como evento
- **Cria:** `VinculoAlteracao` (vinculoId, campo, valorAnterior, valorNovo, vigenteDesde, criadoPorId, criadoEm), RLS, GRANT só INSERT e SELECT (histórico imutável); `src/comum/vigencia.ts` (função pura `valorNaData`, usada depois por jornada da empresa e salário).
- **Modifica:** `vinculos.service.ts` (PATCH de cargo, área e gestor registra a alteração na mesma transação), `GET /vinculos/:id/historico`, `vinculos-leitura.service.ts` (leitura "na data").
- **Regras:** alteração sem mudança de valor não grava evento; `vigenteDesde` no futuro permitida? **Recomendo não** nesta versão (vigência = hoje ou passado, não anterior à admissão); auditoria existente continua.
- **Testes:** sem mudança = sem evento; atomicidade (falha no meio não grava metade); histórico em ordem; leitura na data com 3 alterações; imutabilidade (UPDATE negado pelo papel app).

### 13. Documentos que vencem
- **Modifica:** `DocumentoEnviado.validade?` (Date), migration, `src/admissoes` (conferência define a validade), `src/pessoas` (`GET /pessoas/vencendo?dias=`, contagem no perfil).
- **Regras:** `dias` entre 1 e 365; só vínculos ativos; fuso de São Paulo para "hoje"; validade anterior ao envio recusada.
- **Testes:** fronteira (hoje, +dias, +dias+1), vínculo desligado fora, outro escritório fora, limite de `dias`.

### 18. Lembretes por regra
- **Cria:** `PendenciaRegra` (origem enum, chave natural única por escritório, empresa, pessoa?, venceEm, estado SUGERIDA|ACEITA|DISPENSADA|RESOLVIDA, lembreteId?), RLS; `src/lembretes/pendencias/` (gerador por origem com interface única `FontePendencia`, a origem 13 é a primeira; novas origens entram sem mexer no motor: SOLID aberto/fechado); `GET /lembretes/sugeridos`, `POST /lembretes/sugeridos/:id/aceitar` (cria `Lembrete` e marca ACEITA na mesma transação), `POST .../dispensar`.
- **Regras:** gerar ao listar, idempotente (mesma chave não duplica); pendência cuja causa sumiu vira RESOLVIDA; dispensada não volta enquanto a chave for a mesma; sem notificação externa.
- **Testes:** idempotência (listar 2 vezes), aceitar cria um só lembrete (duplo clique), dispensar persiste, resolução automática, isolamento por escritório, origem nova plugada em teste sem alterar o motor.

### 9. Estabilidade de maternidade
- **Modifica:** `vinculos.service.ts` (desligar dentro da janela = 422 `vinculo em estabilidade de maternidade`), `src/ferias` (leitura da última ausência `MATERNIDADE` do vínculo), DTO do desligamento (`justaCausa: true` + `motivo`).
- **Regras:** janela calculada, não gravada (sem estado para dessincronizar); cancelada a ausência, a janela some; bypass só com justa causa + motivo + auditoria de ação própria.
- **Testes:** fronteira do último dia da janela (±1), licença cancelada, justa causa com e sem motivo, ausência de outro tipo não aciona, TZ nos 3 fusos.

### 8a. Aviso prévio como objeto
- **Cria:** `AvisoPrevio` (vinculoId único, tipo, inicio, fim, reducao), RLS, migration; criado na mesma transação do desligamento.
- **Regras:** `fim` não anterior a `inicio`; duração coerente com o tempo de casa (30 dias + 3 por ano, máx. 90, igual ao motor de rescisão da folha: reusar a função, não duplicar); sem aviso o desligamento segue válido.
- **Testes:** atomicidade com o desligamento, duração acima do limite, reabrir vínculo (remover desligamento) trata o aviso (decisão a registrar no contrato).

### 16a. Formulário do candidato por perfil de módulo
- Começa por **investigação** do formulário público atual (`src/publico`, `src/admissoes`) e proposta de desenho, depois de D4. Sem estimativa fechada até lá. Segurança do link e limites ficam inalterados; campo só existe se o módulo está assinado; cifra no destino.

## 4. NÃO verificado ainda
- Os nomes de colunas e rotas acima são proposta; cada item confirma contra o código ao abrir (ex.: onde a conferência de documento grava, formato exato do DTO de desligamento).
- Regras legais (estabilidade, aviso, FAP) **a validar com contador**.
- Esta leitura do código foi só do schema, controllers e services principais; os specs existentes não foram lidos.
