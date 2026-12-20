> **RASCUNHO para revisão do advogado; não publicar sem revisão.** Data de referência: 2026-12-19. Referências à LGPD (Lei 13.709/2018): NAO verificado: conferir texto da lei.

# Inventário de dados pessoais (praxis.rh)

Lido em 2026-12-19 a partir do código e **conferido uma segunda vez por revisão independente** na mesma data (cada afirmação de cifra abaixo cita arquivo e linha). Fontes: backend/prisma/schema.prisma, backend/src (criptografia, armazenamento, pessoas, admissoes, publico, dp, folha, ferias, ponto, lembretes, mensageria, auditoria, exportacao, ferramentas, limite-tentativas), ops/ e docs/OPERACAO.md. Nenhum teste foi executado: a análise é de leitura.

Legenda de titular: CAND = candidato (ainda não colaborador); COLAB = colaborador (vínculo ativo ou encerrado); USU = usuário da conta do cliente; CONTA = dado da própria conta do cliente.

Cifra: "Sim" = AES-256-GCM, chave derivada por conta (HKDF-SHA256), com AAD tabela|coluna|id|escritorioId (backend/src/criptografia/criptografia.service.ts: AES-GCM nas linhas 253-275, derivação nas linhas 26-50, AAD na linha 52). "NAO cifrado" = gravado em texto na coluna. Cifra é por campo, aplicada pelo app antes de gravar: quem lê o banco sem a chave mestra vê o campo cifrado ilegível, mas vê os campos em claro.

## 1. Dados pessoais de candidato e colaborador

| Dado | Tabela.campo (schema.prisma) | Titular | Sensível | Cifrado em repouso (evidência) | Onde aparece | Finalidade | Base legal sugerida (a validar) |
|---|---|---|---|---|---|---|---|
| Nome | Pessoa.nome (l. 296) | CAND, COLAB | Não | Sim (pessoas/pessoas.service.ts:67; campos.ts:15) | Telas, listagens, holerite, e-mail | Cadastro e contratação | Art. 7 V (procedimento preliminar) e II (obrigação legal, após contratação) |
| CPF, RG, nascimento, endereço, telefone | Pessoa.cpf, rg, nascimento, endereco, telefone (l. 297-301) | CAND, COLAB | CPF e RG são identificadores | Sim (pessoas/campos.ts:6-15; pessoas.service.ts:112-118) | Telas, exportação CSV da admissão, holerite (CPF mascarado) | Cadastro, folha, eSocial | Art. 7 II e V |
| E-mail do candidato | Pessoa.email (l. 302) | CAND | Não | **NAO cifrado** (Achado 1). Gravado normalizado em admissoes/admissoes.service.ts:267-275 | Usado para enviar o link e lembretes (admissoes.service.ts:345-350, 445-460). Não é devolvido nos DTOs de saída lidos (admissoes/dto.ts só tem o campo de entrada, l. 55-57) | Envio do link | Art. 7 V |
| PIS | FolhaCandidato.pisCifrado (l. 1098) | CAND, COLAB | Não | Sim (pessoas/folha-candidato.repositorio.ts:35-37, 152) | Dados para folha | Folha, eSocial | Art. 7 II |
| Dados bancários do candidato (banco, agência, conta, tipo: pessoas/folha-candidato-regras.ts:122-131) | FolhaCandidato.bancoCifrado (l. 1099) | CAND, COLAB | Sim (financeiro) | Sim (mesmo arquivo) | Dados para folha | Pagamento de salário | Art. 7 V e II |
| Dependentes do candidato (nome, CPF, nascimento, parentesco: folha-candidato-regras.ts:43-46) | FolhaCandidato.dependentesCifrado (l. 1100) | CAND e dependentes (terceiros, possivelmente menores) | Sim | Sim (mesmo arquivo) | Cálculo de IRRF e salário-família | Cálculo de tributos | Art. 7 II; base para dados de terceiros: NAO verificado |
| Escolaridade | FolhaCandidato.escolaridade (l. 1101) | CAND | Não | NAO cifrado | Dados do candidato | Cadastro | Art. 7 V |
| Cargo, área, gestor, datas de admissão e de desligamento | Vinculo.cargo, area, gestorVinculoId, dataAdmissao, dataDesligamento (l. 451-457); Admissao.cargo, dataInicio, status (l. 323-325) | COLAB | Não | NAO cifrado | Telas e relatórios | Gestão do vínculo | Art. 7 V e II |
| Histórico de alteração contratual | VinculoAlteracao.campo, valorAnterior, valorNovo, vigenteDesde (l. 502-505) | COLAB | Não | NAO cifrado (guarda cargo, área ou gestor anterior e novo) | Histórico do vínculo | Gestão | Art. 7 II |
| Salário (valor com vigência) | SalarioVigencia.valorCifrado (l. 838) | COLAB | Sim (financeiro) | Sim (folha/mestres.service.ts:482-485); datas desde/ate em claro | Cálculo de folha | Folha | Art. 7 II e V |
| Pensão alimentícia, dados bancários do mestre | MestreFolha.pencao, dadosBancarios (l. 808-809) | COLAB e beneficiário (terceiro) | Sim | Sim (mestres.service.ts:596-600, 630-633; colunas listadas em 347, 360) | Cálculo de folha | Desconto legal, pagamento | Art. 7 II |
| Chave PIX informativa do mestre (CPF, CNPJ, e-mail, telefone ou aleatória) | MestreFolha.dadosBancarios.chavePix (JSON cifrado junto com dadosBancarios) | COLAB e beneficiário (terceiro) | Sim | Sim (cifrarJson, AAD MestreFolha\|dadosBancarios) | Destino informativo do pagamento (pago fora do app) | Informativo | NÃO verificado: base legal a confirmar pelo dono |
| Vale-transporte e benefício (valores) | MestreFolha.vtValorCentavos, beneficioValorCentavos (l. 810-811) | COLAB | Sim (financeiro) | Sim (mestres.service.ts:623-634) | Cálculo de folha | Folha | Art. 7 II |
| Parâmetros do mestre (CBO, sindicato, adicionais, banco de horas, insalubridade e periculosidade) | MestreFolha.cbo, sindicato, *Bps, usaBancoDeHoras (l. 794-806) | COLAB | Não | NAO cifrado | Cálculo de folha | Folha | Art. 7 II |
| Dependentes do mestre | DependenteFolha.nomeCifrado, cpfCifrado (l. 854-855); paraIrrf, paraSalarioFamilia, desde, ate | Dependentes (terceiros) | Sim | Sim nome e CPF (mestres.service.ts:538; 715-723); flags e datas em claro | Cálculo de IRRF e salário-família | Cálculo de tributos | Art. 7 II |
| Valores do holerite (líquido, bases INSS, IRRF, FGTS) | FolhaLinha.liquido, baseInss, baseIrrf, baseFgts, avisos (Json) (l. 924-928) | COLAB | Sim (financeiro) | **NAO cifrado** (Achado 3) | Holerite, relatórios, exportação | Folha | Art. 7 II |
| Verbas da folha | FolhaVerba.codigo, evento, valor, base, tratamento e origens (Json) (l. 943-950) | COLAB | Sim (financeiro) | NAO cifrado | Holerite | Folha | Art. 7 II |
| Adiantamento | AdiantamentoFolha.valor, diaPlanejado (l. 965-966) | COLAB | Sim (financeiro) | NAO cifrado (Achado 3) | Folha | Folha | Art. 7 II |
| Desconto em folha | DescontoFolha.valorCentavos (claro, como adiantamento); DescontoFolha.descricao e autorizacaoRef (CIFRADOS) | COLAB | Sim (financeiro; descricao pode indicar plano de saúde) | valor em claro; texto cifrado | Folha | Folha | Art. 7 II (autorização escrita do colaborador: ver advogado, CLT art. 462) |
| 13o fora da folha | EventoDecimoTerceiro.valorBruto, valorParcela, inss, irrf, liquido (l. 986-990) | COLAB | Sim (financeiro) | NAO cifrado (faltava no rascunho anterior) | Folha | Folha | Art. 7 II |
| Consolidação mensal do vínculo | ConsolidacaoVinculo.dados (Json) (l. 901) | COLAB | Não | NAO cifrado; conteúdo do JSON NAO verificado | Cálculo de folha | Folha | Art. 7 II |
| Rescisão (cálculo) | RescisaoCalculo.resultado (Json) (l. 1009) | COLAB | Sim (financeiro) | **NAO cifrado, confirmado**: grava aviso, entrada (salário em centavos, saldo de FGTS, férias vencidas) e resultado em claro (folha/rescisoes.service.ts:88-101) | Tela de rescisão | Rescisão | Art. 7 II |
| Aviso prévio | AvisoPrevio.tipo, inicio, fim, reducao (l. 1078-1081) | COLAB | Não | NAO cifrado | Dossiê de desligamento | Rescisão | Art. 7 II |
| Motivo do desligamento (processo do DP) | DesligamentoProcesso.motivo (l. 1379) | COLAB | Potencialmente sensível (JUSTA_CAUSA, RESCISAO_INDIRETA...) | NAO cifrado, mas é **valor de lista fixa de 7 opções**, não texto livre (dp/dto-desligamento.ts:15-19; dp/regras/desligamento.ts:11-19) | Dossiê de desligamento | Processo de desligamento | Art. 7 II |
| Motivo da exceção de desligamento (estabilidade) | DesligamentoExcecao.motivo (l. 1116) | COLAB | Sim | **Sim, cifrado** (pessoas/estabilidade.repositorio.ts:102-113; leitura em 163-166). O rascunho anterior dizia "em claro": errado | Tela de estabilidade | Justa causa em estabilidade | Art. 7 II |
| Ponto: horários | MarcacaoPonto.entrada, saidaIntervalo, retornoIntervalo, saida, dia (l. 568-572) | COLAB | Não (jornada) | NAO cifrado | Tela de ponto, relatórios | Controle de jornada | Art. 7 II |
| Ponto: observação | MarcacaoPonto.observacao (l. 573) | COLAB | Pode citar saúde | **Sim** (ponto/marcacoes.service.ts:164-168; leitura 347-350) | Tela de ponto | Controle de jornada | Art. 7 II; art. 11 se citar saúde |
| Ajuste de banco de horas | AjusteBancoHoras.minutos, dia (l. 606-607) em claro; motivo (l. 608) | COLAB | Não | minutos e dia: NAO cifrado. **motivo: Sim** (ponto/banco-horas.service.ts:130-134) | Banco de horas | Controle de jornada | Art. 7 II |
| Férias e ausências | Ausencia.tipo, inicio, fim, situacao, origem, abonoDias, decididoEm (l. 524-538) | COLAB | Não (exceto se o tipo indicar doença) | NAO cifrado | Tela de férias e pedidos | Gestão de férias | Art. 7 II |
| Observação, motivo de recusa e espécie da ausência | Ausencia.observacao, motivoRecusa, especie (l. 528, 536, 539) | COLAB | Pode ter dado de saúde | **Sim, os três** (ferias/ausencia-base.ts:129, 138, 147-150; AADs em ferias/campos.ts:7-19). O rascunho anterior dizia "NAO verificado" | Tela de férias | Gestão | Art. 7 II; art. 11 se indicar saúde |
| ASO: tipo e data de realização | Aso.tipo, realizadaEm (l. 1160-1161) | COLAB | Sim (saúde ocupacional) | **NAO cifrado** (Achado 9) | Tela de saúde ocupacional | Exame obrigatório | Art. 11 II a, NAO verificado |
| ASO: resultado, emissor, observação | Aso.resultadoCifrada, emissorCifrada, observacaoCifrada (l. 1162-1164) | COLAB | Sim (saúde) | Sim (dp/campos-aso.ts; dp/aso.service.ts:229) | Tela de saúde ocupacional | Exame obrigatório | Art. 11 II a, NAO verificado |
| Arquivo do ASO e demais documentos | Arquivo.conteudoCifrado (l. 152), Aso.arquivoId | COLAB | Sim (saúde) | Sim, em Postgres (armazenamento/armazenamento-postgres.ts:25-30) ou MinIO (armazenamento-minio.ts:38-47). **Em produção o modo é Postgres**: o compose de produção de referência (ops/referencia/docker-compose.prod.vps-2026-12-19.yml) não tem MinIO | Download pelo DP | Exame obrigatório | Art. 11 II a, NAO verificado |
| Afastamento | Afastamento.especieCifrada, observacaoCifrada (l. 1245-1246) | COLAB | Sim (saúde) | Sim (dp/campos-afastamento.ts:18-33) | Tela do DP | Gestão de afastamento | Art. 11 II a e Art. 7 II |
| Afastamento: datas e prorrogações | Afastamento.inicio, fim (l. 1247-1248); AfastamentoProrrogacao.inicio, fim (l. 1294-1295) | COLAB | Indireto (período de afastamento) | **NAO cifrado** (faltava no rascunho anterior) | Tela do DP | Gestão de afastamento | Art. 7 II |
| CAT | Cat.naturezaCifrada (l. 1273) cifrada (dp/campos-cat.ts:16-22); Cat.tipo, ocorridoEm, enviadoEm (l. 1271-1272, 1276) | COLAB | Sim (acidente de trabalho) | Natureza: Sim. Tipo e datas: **NAO cifrado** | Tela do DP | Comunicação de acidente | Art. 11 II a, NAO verificado |
| PGR resumido | PgrResumo.agentesCifrada (l. 1226); cargo, risco (l. 1224-1225) | COLAB (por cargo, não por pessoa) | Sim (exposição) | Agentes: Sim (dp/campos-pgr.ts). Cargo e risco: NAO cifrado | Tela do DP | Saúde e segurança | Art. 11 II a, NAO verificado |
| Documentos do candidato (RG/CNH, CPF, comprovante de residência, CTPS, certidão, foto 3x4, título de eleitor) | DocumentoEnviado.tipo, status, mime, tamanho, enviadoEm, conferidoPor, conferidoEm (l. 352-362); Arquivo.conteudoCifrado | CAND, COLAB | Sim (identidade e foto) | Conteúdo: Sim (Postgres em produção). Metadados: NAO cifrado | Conferência pelo RH; tela do candidato | Admissão | Art. 7 V e II |
| Validade de documento | DocumentoEnviado.validade (l. 364) | CAND, COLAB | Não | NAO cifrado | Alertas de vencimento | Controle | Art. 7 II |
| Link do candidato | LinkCandidato.hashToken, expiraEm, revogadoEm, usadoEm (l. 378-381) | CAND | Credencial | Só o SHA-256 do token vai ao banco. Validade de 7 dias (links/link-candidato.service.ts:12) | - | Acesso ao formulário | Art. 46 (segurança) |
| Lembretes e pendências | Lembrete.titulo (l. 394); PendenciaRegra.titulo (l. 425) | COLAB, CAND | Pode citar nome | **Sim, os dois** (lembretes/campos.ts:5-8; lembretes/pendencias/campos.ts:7). O rascunho anterior dizia "NAO verificado". Datas (venceEm) em claro | Painel e lembretes | Gestão | Art. 7 V |
| Passos de checklist | ChecklistPasso.codigo, titulo, alvoEm, papel, feitoEm (l. 1339-1343) | COLAB, CAND | Não (texto de modelo do sistema) | NAO cifrado | Checklists do DP | Gestão | Art. 7 II |
| Assinatura de documento do DP | AssinaturaDocumento.tipo, alvoId, hashConteudo, selo, assinadoPorId, assinadoEm (l. 1206-1212) | COLAB (por referência) | Não | Hash e selo HMAC; sem conteúdo | Dossiê | Prova de integridade | Art. 7 II |
| Empresa cliente | EmpresaCliente.nome, cnpj, regimeTributario, grauRisco, fap (l. 231-239) | CONTA (pessoa jurídica) | Não (dado de PJ) | NAO cifrado | Telas | Cadastro | Art. 7 V (ou fora do escopo, PJ) |

## 2. Dados de usuário e conta (titular: USU)

| Dado | Tabela.campo | Sensível | Cifrado | Observação |
|---|---|---|---|---|
| Nome e e-mail do usuário | Usuario.nome, email (l. 78, 80) | Não | NAO cifrado (o e-mail é o login e é único global) | Login e convites |
| Senha | Usuario.senhaHash (l. 81) | Credencial | Hash bcrypt (auth/auth.service.ts:7) | Política de senha em auth/politica-senha.ts |
| Papel, módulos, situação | Usuario.papel, ativo, desativadoEm (l. 82-85); UsuarioModulo | Não | NAO cifrado | - |
| Sessão | Sessao.hashRefresh, familia, expiraEm, usadoEm, revogadaEm, criadoEm (l. 172-177) | Credencial | Só o hash SHA-256 do refresh token | **Não grava IP nem user-agent** (confirmado: o schema não tem a coluna e o backend só lê `req.ip` no limite de tentativas, limite-tentativas.guard.ts:23) |
| Convite de usuário | ConviteUsuario.hashToken, expiraEm, usadoEm, revogadoEm (l. 191-194) | Credencial | Hash | O convite é enviado direto pelo transporte, fora da fila MensagemEmail (HANDOFF, fatia 2) |
| Limite de tentativas de login e de token de candidato | Mapa em memória (limite-tentativas.guard.ts:36; publico/limite-candidato.ts:15-25) | Contém IP e e-mail | Não se aplica (RAM) | Não persiste; some ao reiniciar o backend; vale para 1 instância (guard, l. 14-15). O backend não configura `trust proxy` (grep sem resultado em backend/src): atrás do proxy, o IP visto pode ser o do proxy. NAO verificado em produção |
| Trilha de auditoria | Auditoria.usuarioId, acao, alvo, em (schema l. 137-141) | Não (ids e ações) | NAO cifrado, sem conteúdo | Somente-acrescentar por trigger (migration 20261117130000_auditoria). Não grava nome, e-mail nem IP (auditoria.service.ts:84-85, 98-110: grava só escritorioId, usuarioId, ação e "Recurso:id") |
| Dados da própria conta | Escritorio.nome, testeAte, testeAvisadoEm (l. 19-24) | Não | NAO cifrado | Escritorio = conta do cliente |
| Arquivo (metadado) | Arquivo.local, criadoEm (l. 153-154) | Não | NAO cifrado | - |

## 3. E-mails transacionais (fila MensagemEmail)

- MensagemEmail.destinatarioCifrado, assuntoCifrado e corpoCifrado são cifrados por linha (AAD próprio por coluna). destinatarioMascara guarda só a máscara (mascara.ts: "j***@g***.com"). Confirmado em mensageria/mensagens.service.ts:113-133. A máscara vale para esta tabela; **não** é aplicada ao Pessoa.email, que fica em claro.
- Origens: ADMISSAO_LINK, LEMBRETE_ADMISSAO, LEMBRETE, PEDIDO, TESTE (admissoes.service.ts, lembretes.service.ts, ferias/pedidos-ausencia.service.ts; as linhas citadas no rascunho anterior não foram reconferidas uma a uma: NAO verificado linha a linha).
- O corpo do e-mail de admissão traz **nome, cargo e o link de acesso com o token** (admissoes/email-admissao.ts:22-62). O token é credencial por até 7 dias.
- Ao enviar, o texto sai **em claro** do app para o Resend (mensageria/transporte.ts:38-52: destinatário, assunto, texto e html). O que é cifrado é só a cópia na fila.
- Estado da fila, tentativas e ultimoErro: NAO cifrado. ultimoErro grava "resend <status>: <mensagem do fornecedor, até 200 caracteres>" (transporte.ts:58-73, mensagens.service.ts:314). Se a mensagem do Resend repete o endereço: NAO verificado.
- Retenção: não há rotina de eliminação da fila.
- GET /mensagens (só ADMIN) lista a fila (mensageria/mensagens.controller.ts:10-17).

## 4. Logs e observabilidade

- Amostra de 15 chamadas do Logger do Nest no backend (grep por logger.warn/error/log, arquivos dp, folha, lembretes, pessoas, mensageria, convite, inicio): quase todas gravam só evento e id (ex.: aso.service.ts:309 `aso_ilegivel`, cat.service.ts:154, afastamentos.service.ts:257, pendencias-regra.service.ts:113, folha-candidato.repositorio.ts:175). Sem CPF, nome ou e-mail nas que li.
- Duas gravam texto de erro: inicio/inicio.service.ts:170-173 grava `erro.stack` e mensageria/mensagens.service.ts:332-334 grava `e.message` do erro de renderização do e-mail. Se esses textos contêm dado pessoal: NAO verificado.
- Erros não tratados (excesso do Nest com stack) e mensagens de erro do Prisma: NAO verificado se podem trazer valor de campo.
- Logs do contêiner (docker logs), acesso HTTP do nginx do host e rotação: NAO verificado. A rotação de 10 MB x 5 (ops/config/daemon.json.exemplo) **não foi aplicada** (OPERACAO.md, seção 9).
- Logs de operação (/var/log/praxis-ops.log etc.): só contagens e mensagens de estado, pelo desenho dos scripts (OPERACAO.md, seção 3). Scripts não instalados na VPS (OPERACAO.md, linha 5).

## 5. Exportações e saídas

- CSV da admissão (exportacao/csv-admissao.ts:3-25): empresa, nome, CPF, RG, nascimento, endereço, telefone, cargo e data de início, **em texto simples**. É entregue na resposta HTTP (admissoes.controller.ts:195-211, com Cache-Control no-store e nosniff). O backend **não grava o arquivo em disco** (grep por writeFile e createWriteStream em backend/src sem resultado). Cada exportação grava a auditoria EXPOROU e marca Admissao.exportadoEm e exportadoPorId (exportacao/exportacao.service.ts:88-93). Depois de baixado, o arquivo está fora do controle do sistema.
- Exportação da folha (folha/exportacao-folha.service.ts): só competência FECHADA, com auditoria EXPOROU na mesma transação (l. 20, 66-71). Lê verbas, bases e líquido por vínculo e pessoaId; o conteúdo exato dos arquivos gerados NAO verificado em detalhe.
- Holerite em PDF (folha/pdf/holerite-tipos.ts:13-22): contém **nome e CPF mascarado** (`cpfMascarado`), cargo, empresa e CNPJ, verbas e líquido. O rascunho anterior dizia "CPF": corrigido. É gerado por requisição; não há gravação em disco no backend. Os controllers de folha usam Cache-Control no-store (folha/linhas.controller.ts:37-80).
- Rota pública do candidato (publico/publico.controller.ts:35): devolve o cadastro do titular com link válido. Não li o service até o fim para provar que não expõe dado de outra pessoa: NAO verificado.
- Dossiê do desligamento (dp/desligamentos.service.ts:165) também grava EXPOROU.
- Não existe exportação completa dos dados de uma pessoa (ver direitos-do-titular.md).

## 6. Backups

- O script de backup (ops/backup/backup-diario.sh:66) faz `pg_dump | gzip`, **sem cifra de arquivo**. O dump leva o banco como está: campos cifrados continuam cifrados; **campos em claro ficam legíveis no arquivo**.
- O desenho do script guarda 14 diários e 8 semanais (backup-diario.sh:15-16; OPERACAO.md, seção 1), cerca de 56 dias para o mais antigo semanal.
- **Estado real: os scripts estão prontos e provados em Postgres descartável, mas NÃO foram instalados na VPS** (OPERACAO.md, linha 5). Na produção há cópias manuais feitas antes de cada release (HANDOFF, atualização de 2026-12-19: `pre-v0.6.0-2026-12-19-1609.sql.gz` em /root/backups/praxis-rh/). Backup diário automático em produção, e a retenção de 14 e 8: NAO verificado. Qualquer promessa de prazo de backup para o cliente depende de o dono instalar os scripts.
- O dump não contém PRAXIS_RH_MASTER_KEY (OPERACAO.md, seção 6). Hoje a chave está no .env.production na VPS, no mesmo servidor do banco: quem toma a VPS inteira leva banco e chave.
- Eliminação feita na base não alcança o backup. Ver retencao-e-eliminacao.md.
- Destino da cópia fora da VPS: DECISAO PENDENTE DO DONO (OPERACAO.md, seção 8).

## 7. Cifra e chave (resumo verificado)

- Algoritmo: AES-256-GCM (criptografia.service.ts:253-275). Chave derivada por conta com HKDF-SHA256 a partir da chave mestra; rótulo "praxis-rh|escritorio|<escritorioId>" congelado (l. 30-50).
- Formato: v1.<kid>.<iv>.<tag>.<ct>. **O código aceita chaveiro** (PRAXIS_RH_MASTER_KEYS com kid, PRAXIS_RH_MASTER_KEY_ATUAL; construtor, l. 140-190): cifra com a chave atual e decifra com qualquer kid presente. O rascunho anterior dizia "não há rotação de chave no código": **incorreto em parte**. O que não existe é uma rotina que recifre os dados antigos com a chave nova; a rotação operacional continua sem plano (OPERACAO.md, seção 6).
- Perda da chave mestra = perda de todos os campos cifrados, inclusive em backup.
- Arquivo: mesmo AAD no Postgres e no MinIO (armazenamento/aad-arquivo.ts).
- Os campos cifrados protegem contra leitura do banco ou do dump sem a chave. Não protegem contra quem tem acesso ao ambiente do backend (a chave está nas variáveis de ambiente do processo).

## 8. Isolamento por conta (RLS)

- 59 das 61 tabelas do schema têm FORCE ROW LEVEL SECURITY nas migrations (comparação dos nomes em backend/prisma/migrations com os models do schema). As 2 sem FORCE são TabelaPeriodicidade e TabelaPrazoAfastamento, tabelas globais de regra sem dado pessoal (schema.prisma, comentário l. 1127-1128).
- O papel do runtime (praxis_rh_app) está sujeito à RLS. O papel dono (praxis_rh_owner) também passa pela RLS, mas pode definir o contexto de qualquer conta (é assim que os jobs e a limpeza de teste funcionam). Logo, o isolamento vale para o app; o acesso administrativo ao banco não é limitado por conta.

## Achados (conferidos)

Situação de cada achado do rascunho anterior após a conferência no código.

1. **E-mail do candidato em claro: CONFIRMADO.** Pessoa.email (schema.prisma:302) não entra em CAMPOS_CIFRADOS (pessoas/campos.ts:15). O comentário de campos.ts:14 ("Todas as colunas de dado da Pessoa sao cifradas") é impreciso para o e-mail. A migration 20261212010000_pessoa_email/migration.sql:1-2 registra que foi decisão da spec guardar em texto simples, "como telefone"; hoje o telefone é cifrado (campos.ts:6-12) e o e-mail não. O e-mail só é lido para enviar o link e lembretes (admissoes.service.ts:345-350, 445-460) e não aparece nos DTOs de saída lidos. Ação: cifrar o e-mail ou aceitar o risco por escrito.
2. **Sem rotina de eliminação de dado pessoal: CONFIRMADO.** Rotas @Delete só em ponto (ponto.controller.ts:120, 215, 258: feriado, ajuste de banco de horas, marcação do dia) e lembretes (lembretes.controller.ts:105). Nenhuma para Pessoa, Admissao, DocumentoEnviado, Arquivo, Vinculo nem Escritorio. ferramentas/testes-vencidos.ts só envia aviso (não há delete no arquivo). A política de 30 dias do teste não tem código. A única rotina que apaga conta inteira é apagarEscritorios em backend/test/acesso-owner.ts, de uso exclusivo de teste.
3. **Valores de folha em claro: CONFIRMADO e ampliado.** FolhaLinha (l. 924-927), FolhaVerba (l. 946-947), AdiantamentoFolha (l. 965), EventoDecimoTerceiro (l. 986-990) e RescisaoCalculo.resultado (l. 1009) guardam valores sem cifra. Só o mestre (salário, pensão, banco, VT, benefício) e os dependentes são cifrados. Decisão de segurança: revisor.
4. **Motivo de desligamento em claro: PARCIALMENTE DESMENTIDO.** DesligamentoExcecao.motivo é **cifrado** (estabilidade.repositorio.ts:102-113). DesligamentoProcesso.motivo está em claro, mas é um valor de lista fixa (7 opções), não texto livre. Continua sendo informação sensível (justa causa); o risco é menor do que "texto livre".
5. **CSV de admissão com dados em texto: CONFIRMADO, mas sem armazenamento.** O CSV tem CPF, RG, nascimento, endereço e telefone em texto, é entregue na resposta HTTP e não é gravado no servidor. Há auditoria EXPOROU e marca exportadoEm/exportadoPorId. O risco é o arquivo baixado.
6. **Logs: PARCIAL.** Das chamadas de Logger lidas, 2 gravam texto de erro (inicio.service.ts:170-173 e mensagens.service.ts:332-334). Logs de contêiner, nginx e erros não tratados: NAO verificado.
7. **Auditoria somente-acrescentar com FK restrita: CONFIRMADO, com ressalva.** Auditoria.usuarioId tem FK composta RESTRICT para Usuario e escritorioId tem FK RESTRICT para Escritorio (schema.prisma:135, 138; migration 20261117130000_auditoria, bloco AddForeignKey). Trigger barra UPDATE, DELETE e TRUNCATE. Ressalva: o desvio app.limpeza_de_teste='1' vale para qualquer transação do **papel dono**, não só para teste; o que impede o uso em produção é convenção (o dono é o papel das migrations e dos jobs), não barreira técnica. O app (praxis_rh_app) não tem DELETE.
8. **Cifra de observação de ausência e títulos de lembrete: DESMENTIDO como lacuna.** Estão cifrados (ver tabela). Corrigido.
9. **Metadados de ASO em claro: CONFIRMADO e ampliado.** Aso.tipo e realizadaEm (l. 1160-1161), Cat.tipo, ocorridoEm, enviadoEm (l. 1271-1272, 1276), Afastamento.inicio e fim (l. 1247-1248) e prorrogações (l. 1294-1295) estão em claro. Quem lê o banco sabe que existe afastamento ou exame, mesmo sem o conteúdo.
10. **Foto 3x4: SEM BIOMETRIA NO CÓDIGO.** Tipo FOTO_3X4 (modelos/tipos-padrao.ts:6, não obrigatório). Busca por biometria e reconhecimento facial sem resultado em backend/src e frontend/src. A classificação jurídica da foto fica com o advogado.
11. **Novo: backup automático em produção não comprovado.** Scripts prontos, não instalados (OPERACAO.md, linha 5). Ver seção 6.
12. **Novo: o código aceita chaveiro, mas não há rotina de recifragem.** Ver seção 7.
13. **Novo: Pessoa.email e Usuario.email em claro.** O de usuário é o login (necessário). O do candidato é o Achado 1.

## Cobertura da tabela de retenção

A tabela de retencao-e-eliminacao.md cobre: candidato, colaborador, ASO e saúde, folha, conta cancelada, sessões, convites e links, fila de e-mail, logs, auditoria e backups. Faltavam, e foram acrescentados lá: ponto e ausências por nome, lembretes e pendências, checklists, exportações baixadas, fila de e-mail com link de candidato, 13o e rescisão, histórico de alteração do vínculo e assinaturas.

## NAO verificado

- Provedor da VPS, localização física dos dados e criptografia de disco.
- Logs de contêiner, do nginx do host e rotação.
- Conteúdo do JSON de ConsolidacaoVinculo, FolhaLinha.avisos, FolhaVerba.tratamento e origens.
- Se erros não tratados ou do Prisma vazam valor de campo para o log.
- Conteúdo de ultimoErro na fila de e-mail e mensagem de erro de renderização.
- Se o service da rota pública do candidato expõe só o necessário.
- Se o backup automático e a retenção 14/8 estão ativos na produção.
- Linhas exatas citadas no rascunho anterior para as origens de e-mail (admissoes.service.ts:417, 478, 515 etc.).
- Cloudflare e Google Forms: ver subprocessadores.md.
- Nenhum teste foi executado: a análise é de leitura.
