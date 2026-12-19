> **RASCUNHO para revisão do advogado; não publicar sem revisão.** Data de referência: 2026-12-19. Referências à LGPD (Lei 13.709/2018): NAO verificado: conferir texto da lei.

# Incidentes com dados pessoais e RIPD simplificado

## Parte 1. Procedimento de resposta a incidente

Incidente: qualquer acesso não autorizado, perda, alteração ou vazamento de dados pessoais, ou falha que possa causar isso (art. 48 da LGPD, NAO verificado: conferir texto da lei).

Prazos abaixo são PROPOSTA a validar com advogado. Não são fato legal.

### 1. Detecção

- Fontes: alerta do monitor (ops/monitor, Telegram; os scripts ainda não estão instalados na VPS, OPERACAO.md linha 5, então hoje esta fonte não existe), log de auditoria, aviso de cliente, aviso de fornecedor, teste de segurança.
- Quem recebe: o dono. Toda suspeita entra em registro na hora, mesmo sem confirmação.

### 2. Contenção (primeiras horas)

- Revogar credenciais afetadas (ver rotação em OPERACAO.md, seção 6).
- Derrubar sessões se preciso (rotação do segredo JWT derruba todos os logins; avisar antes).
- Bloquear a conta ou o acesso afetado.
- Preservar evidências: logs, dump, auditoria. Não apagar nada antes de copiar.
- Não apagar dados para esconder o incidente.

### 3. Avaliação (até [PROPOSTA: 24 horas])

- Quais dados (inventario-de-dados.md), quantos titulares, de quais contas.
- Dado sensível? (saúde, financeiro, documento de identidade).
- Dado cifrado? Sem a chave, o cifrado não se abre. Confirmar se a chave mestra também foi exposta.
- Risco aos titulares: alto ou baixo. Registrar o critério.

### 4. Comunicação

- **Ao controlador (empresa cliente):** sem demora injustificada, e em até [PROPOSTA: 48 horas] depois de confirmado, conforme o DPA (cláusula 7). Conteúdo: natureza dos dados, titulares, medidas tomadas e recomendadas, contato.
- **À ANPD e aos titulares:** responsabilidade da empresa controladora (NAO verificado: prazo e conteúdo, conferir texto da lei e regulamento da ANPD).
- O praxis.rh só comunica diretamente a ANPD ou os titulares se o advogado orientar e a controladora concordar. Pergunta ao advogado.

### 5. Registro

Registro de cada incidente: data da detecção, data da confirmação, dados afetados, titulares, causa, contenção, comunicação, decisão e lições. Guardar fora do banco de dados da conta. Não colocar dado pessoal no registro.

### 6. Lições

Até [PROPOSTA: 15 dias] depois do fechamento: causa-raiz, o que mudar e quem faz.

### Exemplos que o plano deve cobrir

- Chave de e-mail (Resend) vazada: rotacionar, revogar a antiga, checar envios.
- Token de link de candidato em e-mail encaminhado por engano: o token expira; revogar o link (LinkCandidato.revogadoEm).
- Dump de backup em local errado: tratar como incidente de sigilo; avaliar conteúdo do dump (campos em claro, ver inventario-de-dados.md).
- Chave mestra perdida ou exposta: incidente grave. Sem chave, os campos cifrados não se abrem. Exposta: o código aceita um chaveiro (PRAXIS_RH_MASTER_KEYS com chave atual nova; criptografia.service.ts:140-190) e passa a cifrar com a nova, mas **não existe rotina que recifre os dados já gravados** (OPERACAO.md, seção 6): enquanto isso, o dado antigo continua protegido só pela chave exposta.

## Parte 2. RIPD simplificado (Relatório de Impacto à Proteção de Dados)

Relatório simplificado dos fluxos de maior risco. Não é o RIPD final: o advogado e a empresa controladora precisam validar. Art. 38 da LGPD (NAO verificado: conferir texto da lei).

Para cada fluxo: dados, finalidade, riscos, medidas existentes (verificadas no código), risco residual.

### Fluxo 1. Saúde ocupacional no DP (ASO, afastamento, CAT, PGR)

- Dados: resultado, emissor, observação do ASO (cifrados); tipo e data do ASO (em claro); espécie e observação de afastamento (cifrados) e datas de afastamento e prorrogação (em claro); natureza da CAT (cifrada) e tipo e datas da CAT (em claro); agentes do PGR (cifrados).
- Riscos: exposição de condição de saúde do colaborador; uso discriminatório; vazamento.
- Medidas existentes: cifra AES-256-GCM dos campos de conteúdo; controle de acesso por papel; trilha de ações sem conteúdo.
- Lacunas: tipo e data do ASO, datas de afastamento e dados da CAT (tipo e datas) em claro; sem prazo de eliminação (retencao-e-eliminacao.md).
- Risco residual: MÉDIO a ALTO até a lacuna de eliminação e a cifra dos metadados ser resolvidas. Revisor de segurança obrigatório para alterações (item de dado clínico).

### Fluxo 2. Dado bancário e chave PIX (PIX ainda NÃO implementado)

- Dados hoje: dados bancários do candidato e do colaborador (FolhaCandidato.bancoCifrado; MestreFolha.dadosBancarios, cifrados). Valores de salário, VT e benefício (cifrados no mestre); valores de holerite (em claro, Achado 3).
- Riscos: fraude de pagamento; vazamento de dado financeiro.
- Medidas: cifra dos campos do mestre e do candidato; controle de acesso.
- Lacunas: valores de holerite sem cifra (Achado 3); quando chegar o PIX, a chave PIX é dado pessoal (CPF, e-mail ou telefone) e precisa de cifra e de RIPD próprio.
- Risco residual: MÉDIO. Reavaliar antes de implementar o PIX.

### Fluxo 3. Documentos do candidato

- Dados: documentos de identidade, CPF, comprovante de residência, CTPS, certidão, foto 3x4, título de eleitor (conteúdo cifrado em Arquivo, no Postgres em produção; metadados em claro). O e-mail do candidato, usado para enviar o link, fica em claro (Achado 1), e o e-mail enviado ao candidato leva o link com o token (válido por 7 dias) ao Resend e à caixa do candidato.
- Riscos: vazamento de documento de identidade (fraude de identidade); foto sem finalidade clara.
- Medidas: conteúdo cifrado (Postgres ou MinIO) com AAD por linha; link de candidato com só o hash do token no banco e validade de 7 dias; limite de tentativas por IP e por link (em memória, uma instância).
- Lacunas: sem prazo de eliminação para candidato não admitido; e-mail do candidato em claro (Achado 1); lista de documentos "por suposição" (Frente 4, item 7 do plano): minimizar com o primeiro cliente.
- Risco residual: MÉDIO. Fechar a lista de documentos com o cliente piloto (minimização, art. 6 III da LGPD, NAO verificado).

### Fluxo 4. Dossiê do desligamento

- Dados: data do fato, motivo do processo (valor de lista fixa, em claro, Achado 4), pagamento, aviso prévio (em claro), exceções de estabilidade (motivo cifrado), rescisão (cálculo em JSON **em claro**, confirmado em folha/rescisoes.service.ts:88-101).
- Riscos: motivo sensível guardado em claro; registro de decisão sobre pessoa que pode ser questionada.
- Medidas: trilha de ações; controle de acesso.
- Lacunas: motivo do processo e resultado da rescisão em claro; sem prazo de eliminação.
- Risco residual: MÉDIO a ALTO. O motivo é de lista fixa (não texto livre), mas indica justa causa; o cálculo da rescisão traz valores em claro. Reavaliar quando houver decisão de cifrar. Revisor obrigatório.

## Parte 3. Como usar este documento

- Revisar a cada novo fluxo com dado pessoal e a cada mudança de cifra.
- Este RIPD não substitui o do controlador (empresa cliente).

## Decisões pendentes do dono

- DECISAO PENDENTE DO DONO: quem coordena o incidente e quem fala com a empresa cliente.
- DECISAO PENDENTE DO DONO: prazos de comunicação (PROPOSTA: 48 horas ao cliente), com advogado.
- DECISAO PENDENTE DO DONO: o praxis.rh comunica a ANPD diretamente ou só a empresa cliente.
