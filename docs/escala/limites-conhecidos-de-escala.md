# Limites conhecidos de escala

Data: 2026-12-19. Levantamento feito por leitura do código, sem rodar testes de carga nem auditoria de dependências.

Cada item tem evidência em arquivo e linha, ou o fato conferido por busca no código. Custo é hipótese de ordem de grandeza: **P** (até 2 dias), **M** (até 2 semanas), **G** (mais de 2 semanas ou exige decisão de infraestrutura). Ordenado por risco: impacto no cliente multiplicado pela chance de acontecer no piloto ou logo depois.

## Tabela de risco

| # | Ponto | Risco | Custo | Quando pesa |
|---|---|---|---|---|
| 1 | Busca e lista de pessoas leem só as 500 mais recentes | Alto | M a G | Empresa com mais de 500 pessoas |
| 2 | Tabelas legais só até 2026 | Alto (prazo fixo) | P técnico, M de processo | A partir de janeiro de 2027 |
| 3 | Sem importação de pessoas | Alto para implantação | M | Já no piloto |
| 4 | Fila de e-mail sem agendamento | Médio a alto | P | Convite e link de admissão parados |
| 5 | Dados pessoais sem eliminação nem exportação completa | Alto (LGPD) | M a G | Antes de receber dado real de empresa |
| 6 | Limite de tentativas em memória do processo | Médio | P hoje, M com duas instâncias | Quando houver mais de um servidor |
| 7 | Uma VPS e um Postgres | Alto (indisponibilidade) | G | Qualquer queda longa |
| 8 | Exportação contábil sem layout de contabilidade | Médio | M a G | Depois da validação do contador |
| 9 | Observabilidade limitada a log e checagem de saúde | Médio | M | Quando houver incidente sem causa clara |
| 10 | Criação de conta só pelo terminal | Médio (gargalo comercial) | M | Quando vender sem o dono |
| 11 | Testes e2e pesados fora da máquina leve | Médio | M | Quando o time crescer ou o release aumentar |
| 12 | Auditoria de dependências com achados | Médio | M | Antes de release de produção |
| 13 | Orçamento do pacote do front e de CSS | Baixo a médio | P | Em cada release do front |
| 14 | Limites de arquivo sem cota por escritório | Baixo a médio | P a M | Muitos documentos por cliente |

## Detalhes

### 1. Pessoas: busca e lista leem só as 500 mais recentes

Evidências:
- §backend/src/pessoas/pessoas.service.ts§, linhas 33 e 34: §LIMITE_LIDAS = 500§ e §LIMITE_RESULTADOS = 50§.
- §backend/src/pessoas/pessoas.service.ts§, linhas 194 a 206: §buscar§ lê as 500 mais recentes com §take§, decifra o nome de cada uma em memória e filtra no código. O comentário da linha 193 diz isso.
- §backend/src/pessoas/pessoas-cadastro.service.ts§, linhas 32 e 126: a listagem também lê no máximo 500 linhas (§take: LIMITE_LIDAS§), e a paginação é feita sobre esse conjunto.
- Rota: §POST /pessoas/buscar§ (§backend/src/pessoas/pessoas.controller.ts§, linha 65) e §GET /pessoas§ (linha 74).

Efeito: a partir de 500 pessoas, a pessoa mais antiga some da busca e da lista. Não há erro, só falta. Nome é cifrado, então a busca no banco não funciona como SQL comum.

Custo: M para paginação e ordenação no banco com os campos não cifrados; G se a busca por nome exigir índice de texto sobre dado cifrado (exige desenho de criptografia com revisão de segurança).

Ação recomendada: medir quantas empresas passam de 500 pessoas no piloto e tratar antes do primeiro cliente com volume alto. Não deixar a busca silenciosamente incompleta: no mínimo, avisar "resultado limitado às 500 mais recentes".

### 2. Tabelas legais só até 2026

Evidências:
- Busca por §2027§ em §backend/src§ e §backend/prisma/migrations§: nenhum resultado.
- §backend/prisma/migrations/20261211010000_tabelas_legais/migration.sql§, cabeçalho (linhas 4 a 8): o seed é de 2026, conferido em fonte oficial em 2026-12-07. Valores de INSS, teto, salário-família e IRRF estão lá.
- A tabela é versionada por §de§ e §ate§ (§backend/prisma/schema.prisma§, modelo §TabelaLegal§, linhas 754 a 760), então o desenho aceita novas vigências sem código novo.

Efeito: a partir de janeiro de 2027, se nenhuma vigência nova for gravada, o cálculo usa a última tabela disponível. Isso é erro de folha com efeito direto no cliente.

Custo técnico: P para gravar a vigência nova como migration do dono. Custo de processo: M, porque depende de fonte oficial publicada e de validação do contador (Frente 5).

NAO verificado: se as vigências de 2027 já foram publicadas pelas fontes oficiais. Não consultei fonte externa nesta sessão.

Ação recomendada: abrir um item próprio com prazo antes de 1º de janeiro de 2027 e definir quem valida.

### 3. Sem importação de pessoas

Evidências:
- Busca por §xlsx§, §papaparse§, §parseCsv§, §importarPessoas§ e §planilha§ em §backend/src§ e §frontend/src§: nenhum resultado.
- O CSV que existe é de saída: §backend/src/exportacao/csv-admissao.ts§ e §csv-escrita.ts§.
- §docs/piloto/implantacao-assistida.md§ já registra que não existe importação de pessoas.

Efeito: cada cliente é cadastrado uma pessoa por vez. Com 50 colaboradores, a implantação consome horas e aumenta o erro.

Custo: M (leitura de planilha com validação linha a linha, relatório de erros, transação por lote, e cadastro de dado cifrado por linha).

Ação recomendada: decidir se a importação é tarefa do piloto. Se a empresa tiver mais de cerca de 30 pessoas, a recomendação é fazer.

### 4. Fila de e-mail sem agendamento

Evidências:
- §backend/src/mensageria/mensagens.service.ts§, comentário das linhas 24 a 33: o envio tenta na hora (ou logo depois do commit, com §setImmediate§). Se falhar, a mensagem fica em FILA.
- Único caminho de drenagem da fila: §POST /mensagens/reenviar§, só para ADMIN (§backend/src/mensageria/mensagens.controller.ts§, linhas 6 e 24).
- Busca por §@Cron§, §@nestjs/schedule§ e §schedule§ no backend: nenhum resultado para agendamento de fila.
- O cron que existe é só o de testes vencidos (§ops/jobs/cron-testes-vencidos.sh§).

Efeito: se o Resend cair ou a chave faltar, convite e link de admissão ficam parados até alguém clicar. Não há alarme.

Custo: P para um job de drenagem agendado com trava (flock), limite por execução e alerta quando a fila passa de N mensagens ou de X horas.

Ação recomendada: fazer junto com o alerta de saúde (item 9).

### 5. Dados pessoais sem eliminação nem exportação completa

Evidências:
- Busca por eliminação, exportação de dados e portabilidade em §backend/src§: nenhum endpoint de titular.
- Não há §@Delete§ de pessoa. Os §@Delete§ dos controllers são de feriados, banco de horas, ponto e lembretes (busca em §backend/src§ por §@Delete§).
- §docs/legal/retencao-e-eliminacao.md§, seção 2: a rotina de eliminação está descrita e não implementada.
- §docs/legal/direitos-do-titular.md§, seção 6: lacunas conhecidas.

Efeito: sem eliminação, o prazo de retenção não é cumprido. Sem exportação, o pedido do titular não tem resposta pelo sistema.

Custo: M para o job de eliminação com as regras de retenção (já desenhadas); G para exportação completa de dado cifrado com revisão de segurança.

Ação recomendada: validar os prazos com o advogado antes de implementar (Frente 4 e Frente 5).

### 6. Limite de tentativas em memória do processo

Evidência: §backend/src/limite-tentativas/limite-tentativas.guard.ts§, linha 36: §private readonly falhas = new Map<string, { n: number; expiraEm: number }>()§.

Efeito: o contador vale só dentro de um processo. Com duas instâncias do backend, o limite é multiplicado pelo número de instâncias. Reiniciar o processo zera o contador.

Custo: P hoje (aceitável com uma instância). M quando houver mais de uma, porque precisa de contador compartilhado (no Postgres ou em outro armazenamento).

### 7. Uma VPS e um Postgres

Evidências:
- §docker/§ no repositório tem só §initdb§ (sem compose de produção).
- O compose de produção está fora do repositório: o plano da Frente 1, item 3, registra que o arquivo da VPS tem edição local não commitada.
- §ops/jobs/docker-compose.jobs.yml§ é só o override do cron de testes vencidos.
- §ops/backup/backup-diario.sh§ (cabeçalho, linhas 2 e 3) descreve backup diário com retenção de 14 diários e 8 semanais. O plano da Frente 2 (item 1) diz que hoje o dump é manual. **Conflito entre os dois documentos.** Verificar se o agendamento existe na VPS: NAO verificado.

Efeito: uma queda da máquina ou do disco para o sistema inteiro. Restauração depende do último backup válido.

Custo: G para réplica de leitura, failover e segunda máquina. P para backup fora da VPS (decisão de destino, ver plano).

### 8. Exportação contábil sem layout de contabilidade

Evidências:
- §backend/src/exportacao/csv-admissao.ts§ e §backend/src/exportacao/exportacao.service.ts§: exportação de admissão.
- §backend/src/folha/regras/exportacao-canonica.ts§: a exportação da folha é JSON completo e CSV resumo, sem layout de sistema contábil.
- Busca por §Onvio§, §Domínio§ e §contábil§ em §exportacao-canonica.ts§ e em §frontend/src§: nenhum resultado.
- §docs/superpowers/plans/2026-12-19-prontidao-comercial.md§, Frente 5, item do contador: o formato de exportação para a contabilidade está pendente de validação.

Custo: M a G, depois que o contador definir o formato e os exemplos.

### 9. Observabilidade limitada

Evidências:
- Logs: o que existe é o §Logger§ do Nest (por exemplo §backend/src/dp/aso.service.ts§, linha 141).
- Busca por métricas, §prometheus§ e §sentry§ em §backend/src§: nenhum resultado de métrica ou de rastreio de erro.
- Checagem de saúde: §backend/src/saude/saude.controller.ts§ (rota §/api/saude§) e §ops/monitor/checar-saude.sh§, com alerta por §ops/monitor/alertar.sh§ (Telegram, se configurado).

Efeito: erro de cliente, tempo de resposta e fila não têm painel. O diagnóstico depende de ler logs.

Custo: M para métricas básicas (tempo de resposta, erros 5xx, tamanho da fila) e rastreio de erro.

### 10. Criação de conta só pelo terminal

Evidências:
- §backend/src/ferramentas/criar-escritorio.ts§, linha 221: única criação de escritório. Uso na linha 56.
- Não há rota pública de criação de conta (ver §cobranca-e-autoatendimento.md§, seção 2).

Efeito: cada venda passa pelo dono no terminal. Não escala sem o dono.

Custo: M para o autoatendimento (ver o documento de cobrança, seção 14). Depende de decisão de produto.

### 11. Testes e2e pesados fora da máquina leve

Evidências:
- §backend/test§ tem cerca de 114 arquivos, entre helpers e specs e2e (§*.e2e-spec.ts§), que dependem de Postgres e MinIO.
- §frontend/e2e§ tem 11 arquivos, entre fluxos e helpers (§fluxo-*.e2e.ts§ e §rotas.e2e.ts§).
- A regra da máquina leve (§CLAUDE.md§ do dono) proíbe rodar a suíte inteira de uma vez na máquina de desenvolvimento.

Efeito: a validação completa não roda em máquina comum. O release depende de quem tem máquina grande.

Custo: M para uma execução de CI em contêiner descartável com as suítes divididas em lotes.

NAO verificado: tempo total da suíte e taxa de falha intermitente nesta sessão.

### 12. Auditoria de dependências com achados

Evidências:
- §backend/package.json§: §prisma ^6.19.3§ (linha 64); §minio 8.0.7§ (linha 43).
- O plano da Frente 2, item 7, cita oito achados transitivos de §npm audit§ (CLI do Prisma, §minio§ e §stream-json§).

NAO verificado: não rodei §npm audit§ nesta sessão. Os oito achados vêm do plano e precisam ser reconferidos.

Custo: M para subir Prisma e MinIO com ensaio completo de migration.

### 13. Orçamento do pacote do front e de CSS

Evidências:
- §frontend/angular.json§, linhas 40 a 50: orçamento inicial com aviso em 500 kB e erro em 1 MB; orçamento de estilo por componente com aviso em 8 kB e erro em 16 kB.
- O plano da Frente 3, item 4, registra 521,52 kB e 9,53 kB em §tela-configuracoes.scss§. **Valores citados do plano, não medidos nesta sessão.**

Custo: P para dividir a tela pesada em rota sob demanda ou reduzir o estilo.

### 14. Limites de arquivo sem cota por escritório

Evidências:
- §backend/src/documentos/tipo-arquivo.ts§, linha 3: 5 MiB por arquivo.
- §backend/src/publico/publico.controller.ts§, linha 62: upload do candidato com um arquivo por vez e o mesmo limite.
- Busca por cota ou limite de armazenamento total por escritório: nenhum resultado.

Efeito: não há teto de armazenamento por cliente. Um cliente grande pode crescer sem controle e sem cobrança proporcional.

Custo: P para medir o uso por escritório. M para cota com aviso.

## Itens fora da lista

- Pool de conexões e tempo de transação: não verificado nesta sessão.
- Desempenho real sob carga: não medido. Nenhum teste de carga foi rodado.

## Decisões que o dono precisa tomar

1. Prioridade dos itens 1 a 3 antes do piloto: decidir se a importação de pessoas entra no piloto ou se a implantação é manual.
2. Quem valida a vigência de 2027 e em que prazo (item 2).
3. Destino do backup fora da VPS e se o backup diário já está agendado (item 7).
4. DECISAO PENDENTE DO DONO: Aceitar o risco de limite de tentativas em memória enquanto houver uma instância (item 6)?

## NAO verificado

- Vigências de 2027 nas fontes oficiais.
- Estado real do agendamento de backup e da restauração na VPS.
- Resultado de npm audit e tempo da suíte.
- Desempenho sob carga e comportamento com mais de 500 pessoas.
