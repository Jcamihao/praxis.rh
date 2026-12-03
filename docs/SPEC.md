# praxis.rh: especificação do núcleo (Pessoas + Admissão)

Estado: rascunho para revisão do dono, 2026-11-16. Nada aqui foi implementado. O desenho foi aprovado em conversa pelo dono em 2026-11-16; esta spec ainda não foi.

Documentos de origem: `../../rh-pesquisa/validation-report.md` (veredito Fraco e hipóteses), `../../rh-pesquisa/ROADMAP.md` (módulos e regras), `../../rh-pesquisa/prototipo/index.html` (telas de referência com dados fictícios) e `../../praxis.psi/docs/HANDOFF.md` (padrões de segurança reaproveitados).

## 1. Objetivo

Construir a primeira versão real do `praxis.rh` para que um escritório de contabilidade rode admissões de empresas-clientes e a pessoa que cuida do RH desse escritório vá testando cada versão que sair.

A hipótese a testar (do relatório de validação): escritórios de contabilidade que fazem a admissão de funcionários para várias PMEs pagarão uma mensalidade para receber os documentos do candidato completos e legíveis antes do primeiro dia de trabalho, sem cobrar por WhatsApp e sem redigitar no sistema de folha.

O produto ainda não passou da fase de descoberta: o veredito é Fraco, e quem opera o DP não foi ouvido. Por isso a v1 é pequena e descartável nas partes que dependem de resposta do DP (campos do candidato, lista de documentos, formato de exportação).

## 2. Escopo por versão

| Versão | Entrega | Dados | Critério de pronto |
|---|---|---|---|
| R0 | Base de segurança e estrutura: login do escritório, isolamento por escritório (RLS), cifra de dados e arquivos, trilha de auditoria, tabela de módulos, camada de armazenamento. Sem tela de negócio. | Só de teste | Testes de RLS, cifra e sessão verdes, com mutantes mortos e revisão do sonnet. **Feito em 2026-12-01 e mergeado na develop (merge `531fe58`).** |
| R1 | Cadastro de empresa-cliente e modelo de documentos. Criar admissão. Link do candidato com dados e envio de documento. Painel do DP com o que falta, conferência (aprovar ou marcar ilegível). | Fictício | Fluxo inteiro rodando local do link até a admissão completa. **Backend feito em 2026-12-01 e mergeado na develop em 2026-12-03: fluxo inteiro provado por e2e nos três fusos e por `curl` real (telas no Claude Design ficam com o dono).** |
| R2 | Mensagem de cobrança pronta, contagem de dias até o início, gerar novo link, exportação CSV genérica. | Fictício | Uma admissão sai exportada, com auditoria. **Backend feito em 2026-12-03 na branch `feat/r2-exportacao` (aguarda merge): exportação CSV com estado EXPORTADA, limite de 30 por hora, auditoria na mesma transação, `linksGerados` e `exportadoEm` no detalhe. Mensagem de cobrança fica no front (spec). Contrato em `docs/CONTRATO-R2.md`.** |
| R3 | Liberação para dado real. | Real | Revisão de segurança concluída, política de privacidade e aviso ao candidato revisados por pessoa habilitada, riscos da seção 12 tratados ou aceitos por escrito pelo dono. |

Nenhuma versão faz deploy sem pedido explícito do dono. Para a pessoa de RH testar, o app precisa estar no ar: onde hospedar é decisão do dono quando o R1 estiver pronto.

## 3. Atores e papéis

- **Escritório**: o cliente que contrata e paga. É o tenant.
- **ADMIN do escritório**: gerencia usuários, empresas-clientes, modelos de documentos e módulos ligados.
- **ANALISTA do escritório**: cria e conduz admissões, confere documentos, cobra, exporta. Vê todas as empresas-clientes do escritório (padrão adotado; o psi limitava cada psicólogo aos próprios pacientes).
- **Candidato**: terceiro sem login. Acessa por link de uso restrito, vê só a própria admissão.
- **Empresa-cliente (PME)**: não tem login na v1. É um cadastro do escritório.

## 4. Arquitetura

- **Backend**: NestJS 11, Prisma 6, Postgres 16. TypeScript. Pasta `backend/`.
- **Frontend**: Angular 20, standalone, Signals. Pasta `frontend/`. Duas áreas: painel do escritório (com login) e página pública do candidato (`/admissao/:token`).
- **Repositório**: `praxis.rh/`, git local sem remoto. Dois projetos independentes, como no psi.
- Os números de versão acima vêm do handoff do psi e precisam ser conferidos no `package.json` do psi quando o código for aberto.

Módulos do backend: `auth`, `escritorios`, `usuarios`, `empresas`, `modelos-documentos`, `pessoas`, `admissoes`, `documentos`, `links`, `exportacao`, `auditoria`, `criptografia`, `armazenamento`, `modulos`.

### Reaproveitamento do praxis.psi

O dono autorizou adaptar código do `praxis.psi` (decisão de 2026-11-16, ambos são da Praxis). Vale para cifra, RLS, trilha de auditoria, link por token, sessão e padrão de testes. Regras:

- Adaptar e testar de novo no `praxis.rh`, não importar nem referenciar o psi.
- O rótulo do HKDF é `praxis-rh|escritorio|<id>` e fica **congelado desde o primeiro commit**: mudar qualquer caractere depois torna ilegível todo dado cifrado.
- Nunca copiar código do SelahIA.

## 5. Modelo de dados

Todas as tabelas de dado de escritório têm `escritorioId`, RLS ENABLE + FORCE, e FKs filhas que repetem `escritorioId` (checagem de FK ignora RLS). Papéis do banco: `praxis_rh_owner` (migrations, fora do app em produção) e `praxis_rh_app` (o app, com grants mínimos por coluna). O contexto do tenant é aplicado num único serviço, como o `TenantPrismaService` do psi.

| Tabela | Campos principais | Observações |
|---|---|---|
| Escritorio | id, nome, criadoEm | Tenant. |
| Usuario | id, escritorioId, email, senhaHash, papel (ADMIN, ANALISTA), ativo | Senha com hash forte, mecanismo do psi a conferir. |
| Sessao | id, usuarioId, hash do refresh, expiracao | Somente acrescentar e revogar, como no psi. |
| EmpresaCliente | id, escritorioId, nome, cnpj | Nome de empresa não é dado pessoal. |
| ModeloDocumentos | id, escritorioId, empresaClienteId, itens (tipo, obrigatório) | Padrão: os 7 tipos do protótipo, editável. |
| Pessoa | id, escritorioId, empresaClienteId, nome, cpf, rg, nascimento, endereço, telefone (todos cifrados) | Nunca devolver a coluna cifrada. |
| Admissao | id, escritorioId, empresaClienteId, pessoaId, cargo, dataInicio, status | Status: AGUARDANDO_CANDIDATO, EM_CONFERENCIA, COMPLETA, EXPORTADA, CANCELADA. |
| DocumentoEnviado | id, escritorioId, admissaoId, tipo, status, mime, tamanho, arquivoId, enviadoEm, conferidoPor, conferidoEm | Status: PENDENTE, ENVIADO, APROVADO, ILEGIVEL. |
| Arquivo | id, escritorioId, conteudoCifrado (binário) | Só a implementação Postgres do armazenamento usa esta tabela. |
| LinkCandidato | id, escritorioId, admissaoId, hashToken, expiraEm, revogadoEm, usadoEm | Token de 256 bits, só o hash no banco. |
| Auditoria | id, escritorioId, usuarioId (ou null para candidato), acao, alvo, em | Somente acrescentar, trigger barra UPDATE e DELETE. |
| ModuloEscritorio | escritorioId, modulo, ativo | Pessoas e Admissão ligados. Trava no backend recusa rota de módulo desligado. |

Regras de estado:

- Admissão fica COMPLETA quando todo documento obrigatório do modelo está APROVADO e os dados do candidato estão preenchidos. Quem aprova é o analista.
- ILEGIVEL volta o documento para o candidato reenviar. Reenviar substitui o arquivo anterior (a auditoria registra a troca).
- Admissão só vai para EXPORTADA por ação de exportar, e só se estava COMPLETA.

Divergência do protótipo: o protótipo só tinha enviado, falta e ilegível. A spec acrescenta o passo de aprovação pelo analista, que é o que existe na conferência real. O candidato continua vendo apenas "Enviado", "Falta" e "Ilegível".

## 6. Segurança

Esta é a parte que diferencia o produto. Cada item abaixo precisa de teste, e os itens marcados com ★ passam por mutantes e pelo revisor sonnet (regra do dono).

1. ★ **Isolamento por escritório (RLS).** Leitura sem contexto de tenant devolve zero linhas. Um escritório nunca lê dado de outro, nem por FK.
2. ★ **Cifra em repouso.** AES-256-GCM, chave por escritório derivada por HKDF de chave mestra, formato versionado `v1.<kid>.<iv>.<tag>.<ct>`, AAD com tabela, coluna, id e escritório (copiar o cifrado de uma linha para outra faz a leitura falhar), chaveiro com várias chaves. Cifra os campos pessoais e os arquivos.
3. ★ **Link do candidato.** Token de 256 bits, só o hash no banco, validade de 7 dias, revogável. Acesso sem login por policy de hash. O candidato acessa só a própria admissão. A resposta é idêntica para token inexistente, expirado ou revogado. Página com `noindex` e `Referrer-Policy: no-referrer`.
4. ★ **Upload.** Limite de 5 MB, só JPG, PNG e PDF, tipo conferido pelo conteúdo e não pela extensão ou pelo cabeçalho. Nome de arquivo do usuário nunca é usado como caminho. Limite de envios por link e por IP.
5. ★ **Sessão e login.** Cookies httpOnly de acesso e refresh mais proteção contra CSRF, como no psi. Limite de tentativas de login. Sem MFA na v1 (risco registrado, seção 12).
6. **Auditoria.** Somente acrescentar. Registra login, criação de admissão, envio, aprovação, marcação de ilegível, novo link, exportação e download de arquivo.
7. **Exportação.** Só admissão COMPLETA, com limite de uso por hora e auditoria. O arquivo sai em claro (CSV), com a guarda do analista.
8. **Sem dado pessoal em log, URL ou storage do navegador.** O termo de busca no painel nunca vai para URL.

## 7. Armazenamento de arquivos

Interface `ArmazenamentoDocumento` com gravar, ler e apagar por identificador. O arquivo é cifrado no app antes de sair.

- **Agora (opção A):** implementação Postgres, que grava o cifrado na tabela `Arquivo`. O RLS vale para o arquivo, e o backup é um só.
- **Depois (opção C, decisão do dono):** implementação em armazenamento de objetos compatível com S3. Como o arquivo já sai cifrado do app, o provedor só vê bytes cifrados. A migração é uma ferramenta que lê da implementação antiga e grava na nova, sem mudar `DocumentoEnviado`.
- Gatilho para migrar: banco crescendo além do conforto do backup, ou mais de um servidor de app. O dono decide quando.

## 8. Fluxos

**Criar e conduzir uma admissão (analista):**
1. Cria a pessoa (nome e dados mínimos) ou usa uma existente, escolhe a empresa-cliente, cargo e data de início.
2. O sistema cria o `LinkCandidato` e mostra o link uma única vez. Quem perder o link pede "gerar novo link", que revoga o anterior.
3. O analista copia o link e a mensagem pronta e manda por WhatsApp. O app não envia.
4. Acompanha no painel: dias até o início, o que falta, o que está para conferir.
5. Confere cada documento: aprova ou marca ILEGIVEL. Quando tudo está aprovado, a admissão vira COMPLETA.
6. Exporta o CSV.

**Candidato:**
1. Abre o link, vê o nome da empresa, os dias até o início e a lista de documentos.
2. Preenche os dados pessoais (campos a confirmar com o DP: nome, CPF, RG, nascimento, endereço, telefone).
3. Envia cada documento. Pode reenviar enquanto o link valer e o documento não estiver aprovado.

**Mensagem de cobrança:** gerada no painel a partir do que falta e do prazo, com o link atual. O texto fica no front, é editável antes de copiar.

## 9. Interfaces principais

Contrato detalhado de rotas, corpos e erros é produzido no plano (tarefa de contrato). Aqui só os pontos de contato:

- Painel (autenticado): login, sessões, empresas, modelos, pessoas, admissões, documentos (listar, ler arquivo, aprovar, marcar ilegível), links (criar, revogar), exportação, auditoria (leitura pelo ADMIN).
- Público (sem login, por token): ler admissão, salvar dados do candidato, enviar documento. Nenhuma outra rota é pública.

## 10. Testes e revisão

- Teste primeiro. Testes de RLS provam leitura sem contexto igual a zero linhas.
- Nos itens ★ da seção 6, remover a proteção e ver um teste cair (mutante) antes de dizer pronto.
- Suites com `TRUNCATE` ou DDL ficam num grupo serial, como no psi.
- Fluxo de trabalho: dev com haiku, revisão e correção com sonnet, conferência por amostra do agente principal (diff, testes, integração real nos itens de segurança). Revisor sonnet obrigatório em todo item de segurança.
- Back e front juntos numa tarefa: subagentes com contrato em arquivo compartilhado da fase, como na regra do dono.
- Números de teste só entram no handoff depois de rodados.

## 11. Fora do escopo da v1

OCR e IA na conferência, envio automático de WhatsApp, assinatura eletrônica, MFA, antivírus no upload, descarte automático por retenção, layout real do sistema de folha (Domínio), permissão por empresa-cliente, detecção de CPF duplicado, módulos além de Pessoas e Admissão, tela para ligar e desligar módulos, app nas lojas, deploy.

## 12. Riscos e limites

- **Hipótese não validada.** O DP ainda não foi ouvido, e o relatório lista três falhas fatais abertas: a causa do atraso está na PME cliente, falta o usuário e o comprador, e o dado pode não entrar no sistema de folha sem redigitar.
- **Dado pessoal sensível.** RG, CPF e CTPS de pessoas reais. Antes do R3, só dado fictício.
- **Papéis na LGPD (controlador, operador) não definidos.** Quem é controlador entre a PME, o escritório e a Praxis, e o que o aviso ao candidato precisa dizer, deve ser definido por pessoa habilitada. Não é decisão técnica.
- **Sem MFA e sem antivírus na v1.** Um arquivo malicioso enviado por um candidato é aberto pelo analista.
- **Credencial `praxis_rh_owner`** burla triggers de imutabilidade. Só fica fora do app em produção (hardening antes de qualquer deploy).
- **Backup e restauração** ainda sem receita própria; reaproveitar a do psi e provar de novo.
- **Banco crescendo** com arquivos (opção A). Mitigado pela interface e pelo plano de migração.
- Quem testa é a pessoa de RH do escritório, que não opera o DP. O feedback dela cobre bem o fluxo do candidato e menos o painel do analista.

## 13. Decisões abertas do dono

1. Onde hospedar o ambiente de teste a partir do R1.
2. Campos reais do candidato e lista real de documentos (confirmar com o DP).
3. Formato de arquivo que o sistema de folha do escritório importa.
4. Preço e quem paga (escritório ou PME): fora da v1, mas decide o desenho de cobrança depois.
5. Retenção: por quanto tempo guardar documento depois da admissão.
6. Quem revisa política de privacidade e aviso ao candidato antes do R3.
7. Checar o nome `praxis.rh` no INPI e o domínio.
