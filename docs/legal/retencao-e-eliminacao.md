> **RASCUNHO para revisão do advogado; não publicar sem revisão.** Data de referência: 2026-12-19. Referências à LGPD (Lei 13.709/2018): NAO verificado: conferir texto da lei.

# Retenção e eliminação de dados

Prazos propostos por tipo de dado e desenho técnico da rotina de eliminação. **Nada aqui foi implementado.** Os prazos são PROPOSTA a validar com advogado e contador. Não são fato legal. Revisado contra o código em 2026-12-19.

## 1. Tabela de prazos (PROPOSTA a validar)

| Tipo de dado | Onde está | Prazo proposto | Situação hoje | Quem valida |
|---|---|---|---|---|
| Documentos e dados de candidato não admitido | Pessoa, Admissao, DocumentoEnviado, Arquivo, FolhaCandidato, LinkCandidato | PROPOSTA: 90 dias após o encerramento do processo (valor de partida, não é fato legal) | Sem rotina. A admissão cancelada fica no banco (admissoes.controller.ts:214) | Advogado |
| Dados de admissão concluída (antes do vínculo ser encerrado) | Admissao, Pessoa, DocumentoEnviado | Enquanto houver vínculo ativo | Sem rotina | Advogado e contador |
| Dados de colaborador ativo | Vinculo, VinculoAlteracao, Ausencia, MarcacaoPonto, AjusteBancoHoras, folha, documentos | Enquanto durar o vínculo | Sem rotina (não é preciso apagar) | Não se aplica |
| Dados de colaborador desligado | Vinculo, AvisoPrevio, DesligamentoProcesso, DesligamentoExcecao, folha, RescisaoCalculo, EventoDecimoTerceiro, documentos | PROPOSTA: pelo prazo de guarda trabalhista e previdenciária a validar (NAO verificado: prazo exato), depois apagar o que não é obrigatório | Sem rotina | Advogado e contador |
| ASO, afastamento, CAT e PGR (saúde ocupacional) | Aso, Afastamento, AfastamentoProrrogacao, Cat, PgrResumo, arquivo do ASO | PROPOSTA: prazo de guarda a validar (NAO verificado: conferir norma de saúde ocupacional) | Sem rotina | Advogado e médico do trabalho |
| Folha de pagamento | CompetenciaFolha, ConsolidacaoVinculo, FolhaLinha, FolhaVerba, AdiantamentoFolha, MestreFolha, SalarioVigencia, DependenteFolha, holerites | PROPOSTA: prazo fiscal e trabalhista a validar (NAO verificado) | Sem rotina | Contador |
| Lembretes, pendências, checklists e assinaturas do DP | Lembrete, PendenciaRegra, Checklist, ChecklistPasso, AssinaturaDocumento | PROPOSTA: junto com o vínculo ou admissão a que se ligam | Sem rotina | Dono |
| Conta cancelada ou teste vencido | Escritorio (conta), Usuario, todas as tabelas da conta | PROPOSTA: 30 dias após o fim (política existente, ver termos-de-uso.md) e depois apagar tudo | Política existe; rotina NÃO existe (ferramentas/testes-vencidos.ts só envia aviso: não há delete no arquivo) | Dono |
| Sessões expiradas ou revogadas | Sessao | PROPOSTA: 30 dias após expirar | Sem rotina | Dono |
| Convites e links expirados | ConviteUsuario, LinkCandidato (link vale 7 dias: links/link-candidato.service.ts:12) | PROPOSTA: 30 dias após expirar | Sem rotina | Dono |
| Fila de e-mail | MensagemEmail (o corpo cifrado de admissão e lembrete traz o link com token) | PROPOSTA: 90 dias após enviado; falhas, 30 dias | Sem rotina | Dono |
| Logs de aplicação e de contêiner | Saída do Nest e do Docker | PROPOSTA: 30 dias (NAO verificado: estado atual do rodízio de logs) | Rodízio de logs de contêiner ainda não aplicado (OPERACAO.md, seção 9) | Dono |
| Arquivos CSV e PDF baixados pelo usuário | Fora do sistema (computador do usuário) | Não controlável pelo sistema | O CSV de admissão sai em texto simples (inventario-de-dados.md, seção 5); o backend não grava o arquivo | Dono e cliente |
| Trilha de auditoria | Auditoria | DECIDIDO (dono, 2026-12-19): manter por prazo curto e definido pelo advogado, sem texto livre nem dado pessoal além do id (ver seção 4) | Somente-acrescentar por trigger; o app não apaga | Advogado |
| Cópias de segurança | /root/backups/praxis-rh | Desenho do script: 14 diárias e 8 semanais, cerca de 56 dias (OPERACAO.md, seção 1; ops/backup/backup-diario.sh:15-16) | **Scripts prontos, NÃO instalados na VPS** (OPERACAO.md, linha 5). Há cópias manuais antes de cada release. Cópia fora da VPS pendente | Dono |

## 2. Desenho técnico da rotina de eliminação (não implementado)

Base: o padrão do job de testes vencidos (backend/src/ferramentas/testes-vencidos.ts) e da limpeza de órfãos (backend/src/ferramentas/limpar-orfaos.ts). A única rotina que hoje apaga uma conta inteira é a limpeza das suites de teste, apagarEscritorios em backend/test/acesso-owner.ts:34-142: serve de roteiro da ordem de tabelas, **não** é código de produção.

### 2.1 Execução

- Um job de linha de comando, idempotente, rodado por cron (como o de testes vencidos, ops/jobs/cron-testes-vencidos.sh), com trava (flock).
- Modo padrão é dry-run: só conta e não apaga. Apagar exige flag explícita.
- Limite por execução (como LIMITE_POR_EXECUCAO = 200 em testes-vencidos.ts:10), para não travar o banco.
- Cada conta é tratada em transação própria.
- Relatório só com contagens por tabela (apagados=N, mantidos=M), sem valor de campo, nome, CPF nem e-mail. Mesmo padrão de saída do limpar-orfaos.ts (apagados=N mantidos=M).

### 2.2 Como alcançar os dados (FORCE RLS)

- 59 das 61 tabelas têm FORCE ROW LEVEL SECURITY (as 2 exceções são tabelas globais de regra). O papel dono também passa pela RLS: o job roda com o papel dono e lê cada conta sob o contexto dela (set_config app.current_escritorio_id, como em testes-vencidos.ts:43 e 57, e como TenantPrismaService.run faz em acesso-owner.ts).
- A lista de contas candidatas (conta sem uso, teste vencido) precisa de uma política própria de leitura com GUC de job, como a policy teste_vencido_lookup (migration 20261227100000_teste_ate, FOR SELECT em Escritorio, aberta pelo GUC app.job_testes_vencidos, testes-vencidos.ts:26). Para a eliminação, isso é nova migration e precisa de revisão de segurança.
- Migration que mexe em dado de tabela com FORCE precisa soltar a trava antes (lição do release v0.6.0 no HANDOFF; guard src/prisma/migracoes-dados-rls.spec.ts na develop).

### 2.3 Ordem de eliminação (FK)

- Quase todas as relações são ON DELETE RESTRICT (as exceções: Afastamento.ausenciaOrigemId e Cat.afastamentoId são SET NULL). A ordem é de filhos para pais. A lista completa e atual está em apagarEscritorios (backend/test/acesso-owner.ts:34-142). Exemplos: FolhaVerba antes de FolhaLinha; FolhaLinha antes de CompetenciaFolha; DependenteFolha e SalarioVigencia antes de MestreFolha; Aso, DocumentoEnviado e ConvencaoFolha antes de Arquivo (são as tabelas com FK para Arquivo; Afastamento **não** referencia Arquivo); Vinculo antes de Pessoa; FolhaCandidato antes de Pessoa; Sessao, ConviteUsuario e UsuarioModulo antes de Usuario; Usuario antes de Escritorio.
- Gerar a ordem a partir do schema (ordem topológica) ou manter a lista de acesso-owner.ts como fonte, com um teste que falhe quando um model novo não entrar na lista. NAO verificado se esse teste existe.
- Usuario não pode ser apagado enquanto houver Auditoria que o referencia (FK composta RESTRICT). Ver seção 4.

### 2.4 Arquivos no armazenamento

- Postgres: Arquivo.conteudoCifrado é apagado junto com a linha. **É o modo de produção** (o compose de produção de referência não tem MinIO).
- MinIO (modo minio, se um dia for usado): o objeto segue a chave <escritorioId>/<arquivoId> (armazenamento-minio.ts:19-21; padrão de limpar-orfaos.ts). Apagar tira só a linha, e o objeto vira órfão até a limpeza (comentário em armazenamento-minio.ts:22-27). Portanto a eliminação com MinIO precisa de uma segunda etapa: apagar o objeto e confirmar.
- Objetos sem linha são tratados pela limpeza de órfãos já existente, com idade mínima de 1 hora (limpar-orfaos.ts:13). Essa limpeza só roda no modo minio (limpar-orfaos.ts, função executar).

### 2.5 Regras de segurança

- A trilha de auditoria: o trigger barra UPDATE, DELETE e TRUNCATE. **O único desvio é DELETE feito pelo papel dono da tabela com app.limpeza_de_teste='1' na mesma transação** (migration 20261117130000_auditoria, função auditoria_somente_acrescentar). O app (praxis_rh_app) não tem DELETE e não usa o desvio. Mas o job de eliminação roda como dono: portanto o desvio estaria tecnicamente ao alcance dele. O nome da flag diz "teste", porém a barreira é o papel, não o ambiente. Se a decisão da seção 4 for apagar a trilha, o desvio deve ser trocado por uma regra explícita e revisada, e não reaproveitar a flag de teste.
- Não apagar nada de conta ativa.
- Sem apagar sem registro: o job registra em relatório a contagem e a data, sem o conteúdo.
- Teste em banco novo com dados de semente, em um fuso só (TZ=America/Sao_Paulo), e em dry-run antes do modo real.

### 2.6 Backups

- A eliminação na base não alcança os backups. Um dado apagado continua nas cópias até elas expirarem (desenho do script: cerca de 56 dias; hoje as cópias automáticas não estão instaladas, e as manuais de release não têm prazo de expiração definido: NAO verificado).
- Isso deve estar no DPA (cláusula 8.2) e na política de privacidade.
- Restaurar um backup antigo faz reaparecer dado que já foi eliminado. Procedimento: depois de restaurar, rodar de novo o job de eliminação antes de liberar o acesso. PROPOSTA a validar.

## 3. O que NÃO apagar (propostas)

- Trilha de auditoria: ver seção 4.
- Dados que a lei obriga a guardar por prazo certo (folha, saúde ocupacional, se confirmado): até o prazo.
- Dados de conta ainda cobrada: nenhum.

## 4. DECISÃO PENDENTE DO DONO: trilha de auditoria

Pergunta completa: a trilha de auditoria (Auditoria, só ids e ações, sem conteúdo) deve ser apagada pela rotina de eliminação, ou fica guardada por prazo próprio, mesmo depois do fim do contrato e da eliminação dos dados da conta?

Dados: a trilha é somente-acrescentar por trigger. A FK composta impede apagar o usuário (e a conta) enquanto houver registro. Ela contém id de usuário e de recurso, o que pode identificar pessoas indiretamente.

Recomendação: manter a trilha por prazo fixo curto (a definir com advogado) e apagar ao fim desse prazo. Isso exige mudança na migration (nova exceção ao trigger, separada da flag de teste), com revisão de segurança.

## 5. Ponto de decisão antes de implementar

Antes de codar a rotina: (a) aprovar a tabela da seção 1; (b) decidir a trilha (seção 4); (c) decidir se "eliminar" significa apagar ou anonimizar (recomendação: apagar o que não é obrigatório e anonimizar o que a lei exige guardar). Atenção: anonimizar campos cifrados exige gravar valor novo com o AAD correto; apagar a chave não é opção (a chave é por conta, derivada da chave mestra única).

## Decisões pendentes do dono

- DECISAO PENDENTE DO DONO: prazos finais da tabela da seção 1, com advogado e contador.
- DECIDIDO (dono, 2026-12-19, "recomendação"): trilha de auditoria (seção 4): manter por prazo curto, definido pelo advogado.
- DECISAO PENDENTE DO DONO: apagar ou anonimizar (seção 5).
- DECISAO PENDENTE DO DONO: instalar o backup automático e escolher a cópia fora da VPS e a frequência (OPERACAO.md, seção 8).
