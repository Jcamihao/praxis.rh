# R1: fluxo de admissão com dado fictício (design)

Data: 2026-12-01. Branch: `feat/r1-fluxo` (base `develop`). Estado: aguarda aprovação do dono. Revisado por um construtor externo em 2026-12-01; as perguntas dele foram respondidas neste texto. Spec de origem: `docs/SPEC.md` (seções 5, 6, 8 e 9). O que não está em conversa com o dono está marcado como **minha escolha**.

## Intenção e porquê

O dono quer que a pessoa de RH de um escritório de contabilidade teste, versão a versão, o fluxo de admissão inteiro: do link enviado ao candidato até a admissão completa e conferida. O R1 entrega esse fluxo com dado fictício. O dono fará as telas no Claude Design; por isso este trabalho entrega o **backend completo e testado** mais dois documentos que destravam as telas: o contrato da API e o briefing das telas.

## Metas, não-metas e anti-metas

**Metas**
- Backend do R1 pronto: empresas-clientes, modelos de documentos, pessoas, admissões, link do candidato, rotas públicas do candidato, conferência de documentos e painel do que falta.
- `docs/CONTRATO-R1.md` e `docs/TELAS-R1.md` escritos e aprovados antes da implementação.
- Segurança provada por teste, mutantes e revisão sonnet nas fatias sensíveis.

**Não-metas (ficam para depois)**
- Frontend Angular (o dono faz as telas no Claude Design).
- Mensagem de cobrança, gerar novo link com contagem, exportação CSV (R2). Dado real, política de privacidade e antivírus (R3).
- Envio automático por WhatsApp ou e-mail. Hospedagem e deploy. MFA.
- Busca ou duplicidade por CPF (o CPF é cifrado e não há índice cego na v1).

**Anti-metas (seria falha mesmo que tudo "funcione")**
- Qualquer resposta devolver coluna cifrada ou dado de outro escritório.
- O token do link aparecer em log, em URL de API ou no banco em texto puro.
- O candidato ver ou alterar outra admissão que não a do próprio link.

## Restrições

Herdadas do R0 e valem sem exceção: RLS `ENABLE` + `FORCE` em toda tabela com `escritorioId`, FKs filhas repetindo `escritorioId`, grants mínimos por coluna ao `praxis_rh_app`, cifra AES-256-GCM com AAD `tabela|coluna|id|escritorioId`, contexto de tenant só via `TenantPrismaService`, auditoria somente acrescentar, identidade sempre do token autenticado, uma camada só fala com o armazenamento (`ArmazenamentoDocumento`). Mensagens de erro nunca ecoam valor digitado. Dev em haiku, revisor sonnet, esforço medium, um subagente por vez, execução leve nesta máquina (WSL).

## Abordagens consideradas

- **A. Fatias direto no código.** Cada fatia vai do banco à rota; o contrato só no fim. Descartada: o frontend esperaria o backend inteiro.
- **B. Camadas** (todas as tabelas, depois serviços, depois rotas). Descartada: nada roda de ponta a ponta até o fim e o teste do fluxo vem tardio.
- **C. Contrato primeiro, depois fatias.** Escolhida pelo dono em 2026-12-01. O contrato e o briefing de telas saem primeiro e o dono já leva ao Claude Design enquanto o backend anda.

## Entregas, em ordem

1. **Contrato e briefing** (`docs/CONTRATO-R1.md`, `docs/TELAS-R1.md`). Markdown, sem Swagger (**minha escolha**: evita dependência). Aprovação do dono antes da fatia 2.
2. **Fatia 1: empresas-clientes e modelos de documentos.**
3. **Fatia 2: pessoa, admissão e link do candidato.**
4. **Fatia 3 ★: rotas públicas do candidato** (ler admissão, salvar dados, enviar documento). Única parte sem login.
5. **Fatia 4: conferência** (aprovar, marcar ilegível), painel do que falta, cancelar admissão e leitura de documento pelo analista.
6. **Fechamento:** teste do fluxo completo de ponta a ponta, `docs/MUTANTES-R1.md`, handoff.

★ = segurança: revisor sonnet obrigatório e mutantes.

## Decisões de desenho (todas **minha escolha**, salvo quando dito)

**Dados.** Tabelas novas, todas com `escritorioId`, RLS e grants mínimos: `EmpresaCliente`, `ModeloDocumentos` e `ItemModelo` (tipo, obrigatório), `Pessoa`, `Admissao`, `DocumentoEnviado`, `LinkCandidato`. `Pessoa` guarda cifrados nome, CPF, RG, nascimento, endereço e telefone; nenhuma rota devolve a coluna cifrada, só o texto decifrado para quem tem acesso. CPF é validado pelos dígitos verificadores; RG é texto livre.

**Papéis.** ADMIN gerencia empresas e modelos. ADMIN e ANALISTA criam e conduzem admissões, conferem e leem documentos. ANALISTA vê todas as empresas do escritório (spec). Rotas do painel exigem os módulos `PESSOAS` ou `ADMISSAO` ligados; rotas públicas exigem `ADMISSAO` ligado no escritório do link.

**Documentos padrão (assumido, o protótipo não está disponível).** Sete tipos, editáveis por modelo: RG ou CNH, CPF, comprovante de residência, foto 3x4, CTPS, título de eleitor, certidão de nascimento ou casamento. O dono confirma a lista real com o DP depois.

**Link do candidato.** Token de 256 bits, só o hash SHA-256 no banco, mostrado uma única vez ao analista. Validade fixa de 7 dias, como na spec (seção 6, item 3); quem precisar de mais gera novo link, que revoga o anterior. Token inválido, expirado ou revogado responde sempre o mesmo 404 genérico (sem enumeração). O token viaja no cabeçalho `x-link-token`, nunca na URL da API; a rota do frontend (`/admissao/:token`) o lê e o repassa. Acesso por link usa uma policy de banco própria (`link_lookup`, no mesmo padrão do `login_lookup`) e assume o escritório lido da linha do link, nunca do cliente. Limites nas rotas públicas, reaproveitando o mecanismo em memória do login (uma instância): 20 falhas de token por IP em 15 minutos e 20 envios de documento por link por hora (números meus, ajustáveis). Atrás de proxy o IP só vale com `trust proxy` configurado: isso entra na decisão de hospedagem. A resposta pública leva `noindex` e `Referrer-Policy: no-referrer` (spec).

**Estados da admissão.** AGUARDANDO_CANDIDATO, EM_CONFERENCIA, COMPLETA e CANCELADA. Vai para EM_CONFERENCIA quando os dados estão preenchidos e todo documento obrigatório foi enviado. Volta para AGUARDANDO_CANDIDATO se o analista marcar um documento como ILEGÍVEL. Vira COMPLETA quando todo obrigatório está APROVADO e os dados estão preenchidos. `EXPORTADA` é do R2. Com o link revogado, expirado, ou admissão COMPLETA ou CANCELADA, o candidato não escreve mais (409); documento APROVADO não pode ser substituído.

**Upload.** Até 5 MB (spec), só PDF, JPEG e PNG, conferido pelos bytes iniciais e não só pelo cabeçalho; nome do arquivo original não é guardado. Um documento por tipo por admissão; reenviar troca o arquivo na mesma transação. Leitura pelo analista sai com `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` e `Cache-Control: no-store`. Sem antivírus na v1 (risco já aceito na spec).

**Pessoa: quem preenche o quê.** O analista cria a pessoa só com o nome. O candidato preenche CPF, RG, nascimento, endereço e telefone. "Dados preenchidos" = os seis campos não vazios. Os cinco campos do candidato são anuláveis até lá. A lista real de campos vem do DP depois e entra por migration.

**Reuso de pessoa.** O analista pode escolher uma pessoa existente. Como o nome é cifrado, a busca roda no app: decifra os nomes do escritório (teto de 500) e filtra em memória. O termo de busca vai no corpo de um `POST`, nunca na URL (spec, seção 6, item 8). Sem busca por CPF.

**Modelo e admissão.** Cada empresa-cliente nasce com um modelo padrão de 7 itens, editável pelo ADMIN. Ao criar a admissão, o sistema cria um `DocumentoEnviado` PENDENTE por item, copiando tipo e obrigatoriedade (instantâneo). Editar o modelo depois muda só as admissões futuras.

**Fora do caminho feliz.** O estado da admissão é recalculado dos estados dos documentos, dentro da transação, com `FOR NO KEY UPDATE` na linha da admissão. Reenviar documento ENVIADO ou ILEGÍVEL o deixa ENVIADO. O analista pode marcar ILEGÍVEL um documento APROVADO enquanto a admissão não está COMPLETA. Admissão COMPLETA só admite cancelar (não há desfazer no R1). Cancelar revoga o link.

**O que o candidato vê.** Nome da empresa-cliente, cargo, dias até o início, os próprios dados e a lista de documentos com "Enviado" (inclui APROVADO), "Falta" ou "Ilegível". Ele edita dados e documentos enquanto o link vale e a admissão está AGUARDANDO_CANDIDATO ou EM_CONFERENCIA.

**Módulos nas rotas.** `PESSOAS`: rotas de pessoa. `ADMISSAO`: empresas, modelos, admissões, conferência e rotas públicas.

**Auditoria.** O alvo é a admissão (tipo e id). Ações novas: criação de empresa, modelo, pessoa e admissão; geração e revogação de link; salvar dados e enviar documento (com `usuarioId` nulo, candidato); aprovar, marcar ilegível, ler documento e cancelar. A tabela só acrescenta, como no R0.

**Listas.** Paginação simples (limite máximo 50). O painel devolve por admissão: dias até o início, documentos pendentes e documentos para conferir.

## Testes e revisão

Cada tabela nova tem teste de RLS (ENABLE e FORCE, isolamento entre escritórios) e teste de grants (`has_column_privilege`, como o `grants.e2e-spec.ts`). Cada fatia tem unitários e e2e. Mutantes e revisão sonnet nas fatias ★ (3, e a cifra de `Pessoa` na fatia 2). O fim tem e2e do fluxo completo e integração real com `curl`. Números só entram no handoff depois de rodados, nas três zonas de fuso só se houver lógica de data (há: dias até o início e validade do link).

## O que fica para o construtor

Nomes de rotas e de campos (o contrato fixa), formato exato dos erros, índices, divisão em arquivos e módulos NestJS, texto das mensagens, tamanho de página padrão.

## Decisões abertas do dono (não bloqueiam o R1)

Campos reais do candidato e lista real de documentos; formato de exportação da folha (R2); retenção dos documentos; onde hospedar o ambiente de teste.
