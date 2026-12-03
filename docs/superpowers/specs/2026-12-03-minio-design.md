# Armazenamento de documentos no MinIO (design curto)

Data: 2026-12-03. Branch: `feat/r3-minio` (base `develop`, com R1 e R2). Estado: aguarda aprovação do dono. O que não foi conversado com o dono está marcado como **minha escolha**.

## Intenção e porquê

O dono definiu a stack: Angular 20, NestJS, Postgres e **MinIO**, sem RabbitMQ (2026-12-03). Hoje o arquivo do candidato fica cifrado dentro do Postgres (tabela `Arquivo`, coluna `conteudoCifrado`). O MinIO passa a guardar os bytes cifrados; o Postgres guarda só o ponteiro e o vínculo com o escritório. Nada muda para quem chama: a interface `ArmazenamentoDocumento` continua a mesma.

## Metas, não-metas e anti-metas

**Metas**
- Nova implementação `ArmazenamentoMinio` da interface `ArmazenamentoDocumento` (gravar, ler, apagar), escolhida por variável de ambiente.
- Cifra AES-256-GCM mantida, antes de gravar: o bucket nunca guarda byte em claro.
- Isolamento entre escritórios provado por teste, também no nível do objeto.

**Não-metas**
- RabbitMQ, antivírus, retenção e descarte automático, migração de dado real (hoje só há dado fictício), URL assinada para o navegador baixar direto (o app continua intermediando o download).

**Anti-metas**
- Documento em claro no bucket; ponteiro apontando para objeto que não existe; objeto de um escritório lido por outro; credencial do MinIO em log, em erro ou em repositório.

## Restrições

Herdadas: Clean Architecture, Clean Code e SOLID; só uma camada fala com o armazenamento; AAD `Arquivo|conteudoCifrado|id|escritorioId`; RLS e grants mínimos em `Arquivo`; erros nunca ecoam valor; máquina WSL leve (um contêiner por vez, salvo exceção do dono).

## Abordagens

- **A. Ponteiro no Postgres, bytes cifrados no MinIO, objeto imutável.** Escolhida.
- B. Só MinIO, sem linha em `Arquivo`. Descartada: perde a FK composta que garante o mesmo escritório e a RLS.
- C. URL assinada direto para o navegador. Descartada: o arquivo sairia do controle do app e da auditoria de leitura.

## Desenho (minha escolha)

- **Chave do objeto:** `<escritorioId>/<arquivoId>` em um bucket único, privado, sem acesso anônimo. O `arquivoId` é o UUID gerado pelo app (o mesmo do AAD).
- **gravar:** gera o id, cifra com o AAD, **envia o objeto ao MinIO primeiro**, depois insere a linha `Arquivo` (sem `conteudoCifrado`) na transação do chamador. Se a transação desfizer, sobra um objeto órfão, cifrado e inalcançável.
- **ler:** confere a linha em `Arquivo` pelo `(id, escritorioId)` (RLS), busca o objeto, decifra. Linha ausente: `null`. Objeto ausente com linha presente: erro explícito, nunca `null` silencioso. Decifragem falha: erro, como hoje.
- **apagar:** remove só a linha (dentro da transação) e devolve `true`/`false`; o objeto vira órfão. Apagar o objeto antes do commit poderia deixar a linha apontando para o vazio se a transação desfizesse.
- **Órfãos:** comando `npm run armazenamento:limpar-orfaos` lista o bucket, ignora objetos com menos de 1 hora (gravação em curso) e apaga os que não têm linha em `Arquivo`. Roda por pedido; sem agendador (não-meta).
- **Banco:** migration torna `conteudoCifrado` opcional (`NULL` quando o objeto está no MinIO) e acrescenta coluna `local` com CHECK `IN ('POSTGRES','MINIO')`. A linha diz onde estão os bytes, então as duas implementações convivem e dado antigo continua legível. O grant por coluna acompanha.
- **Seleção:** `PRAXIS_RH_ARMAZENAMENTO` = `postgres` ou `minio`. Com `minio`, o boot exige `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` e `MINIO_USE_SSL`; falta de variável derruba o boot com mensagem sem valor. O módulo escolhe a implementação por fábrica (Open/Closed).
- **Cliente:** pacote oficial `minio` (mais leve que o SDK da AWS), isolado atrás da interface; nenhum outro arquivo importa o pacote.
- **Falhas:** erro do MinIO vira erro genérico sem endpoint nem credencial. Gravação com falha do MinIO não cria linha.

## Testes e revisão

Unitários da `ArmazenamentoMinio` com cliente falso (AAD, cifra antes do envio, ordem objeto-depois-linha, escritório no caminho, objeto ausente, falha do cliente sem vazar credencial). E2E real contra MinIO descartável: ida e volta de 0 byte, PDF e 5 MB; isolamento entre dois escritórios; reenvio troca o arquivo; falha injetada entre o envio do objeto e o insert não deixa linha órfã; comando de limpeza. Revisor sonnet e mutantes (item sensível: dado pessoal). Os e2e existentes continuam com `postgres`.

## Para o construtor

Nome dos arquivos, formato das mensagens, tamanho das partes do envio, política exata do bucket.

## Decisões abertas do dono

Retenção e descarte dos documentos; hospedagem do MinIO e backup do bucket; rotação das credenciais do MinIO.
