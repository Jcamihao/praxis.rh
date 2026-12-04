# Briefing das telas do R1

Este documento é o briefing para o dono levar ao Claude Design. Descreve o que cada tela precisa mostrar e fazer. Não fecha layout: a forma visual fica com o Claude Design e com o dono.

Contrato de rotas, campos e erros: `docs/CONTRATO-R1.md`. Cada ação abaixo aponta para uma rota desse contrato.

## 0. Marca e estilo

- Preto `#0B0B0C`, branco e azul céu `#38B6FF`.
- Fontes: Red Hat Display (títulos) e Red Hat Text (texto corrido).
- Tom: direto e claro, frase curta, sem jargão. Quem usa o painel é a pessoa de RH do escritório de contabilidade. Quem usa a área do candidato é uma pessoa que talvez use só o celular.

## 1. Área do painel (analista e administrador)

Usa cookies de sessão e CSRF (ver CONTRATO-R1.md, 1.2). Quem não está logado vai para o login.

### 1.1 Login

- Rota do frontend: `/login` (proposta).
- Dados exibidos: nada, além do formulário.
- Ações:
  - Entrar: `POST /auth/login`.
  - Ao abrir o painel com cookie vencido: `POST /auth/renovar`.
  - Ao sair: `POST /auth/sair` (e `POST /auth/sair-de-todos` em menu separado).
- Estados: carregando (botão desabilitado); erro de credencial ("E-mail ou senha não conferem"); bloqueio por tentativas (mostrar o tempo do `Retry-After`, texto a definir).
- Texto: não mostrar qual campo errou (mesma mensagem para e-mail e senha).

### 1.2 Lista de admissões

- Rota do frontend: `/admissoes` (proposta).
- Dados exibidos (AdmissaoPainelDto): nome da pessoa (`pessoaNome`), empresa (`empresaNome`), cargo, data de início (`dataInicio`), dias até o início (`diasAteInicio`), status (`status`), pendentes (`pendentes`), para conferir (`paraConferir`).
- Filtros: por status (valores de StatusAdmissao). Filtro por nome não existe no contrato (lacuna, ver seção 4).
- Indicadores (no topo): total de admissões abertas, quantas vencem em até 7 dias (calculado no frontend a partir de `diasAteInicio`), quantas para conferir (soma de `paraConferir`).
- Ações:
  - Abrir admissão: `GET /admissoes/:id`.
  - Nova admissão: botão que leva à tela 1.3.
  - Paginação: `GET /admissoes` com `limite` e `pagina` (máximo 50).
- Estados:
  - Vazio: "Nenhuma admissão ainda. Crie a primeira." com botão para a tela 1.3.
  - Carregando: linhas de esqueleto.
  - Erro: "Não foi possível carregar a lista." com botão tentar de novo.
- Texto: status em português: "Aguardando candidato", "Em conferência", "Completa", "Cancelada".

### 1.3 Nova admissão

- Rota do frontend: `/admissoes/nova` (proposta).
- Campos do formulário:
  - Empresa-cliente: escolha de `GET /empresas` (lista paginada; o analista escolhe uma).
  - Pessoa: escolher uma existente (busca por nome: `POST /pessoas/buscar`) ou criar nova (só nome: `POST /pessoas`).
  - Cargo: texto, 1 a 80 caracteres (`cargo`).
  - Data de início: data (`dataInicio`, formato AAAA-MM-DD).
- Ações:
  - Carregar empresas: `GET /empresas`.
  - Buscar pessoa: `POST /pessoas/buscar` (termo no corpo).
  - Criar pessoa: `POST /pessoas`.
  - Salvar admissão: `POST /admissoes`. A resposta traz o link uma vez. Mostrar o link (montado como `/app/admissao/<token>` no domínio do painel, ver CONTRATO 5.8) com botão copiar, e avisar que ele some ao sair da tela.
- Estados:
  - Carregando: botão desabilitado.
  - Erro de validação: mensagem perto do campo (texto a definir).
  - Erro de empresa ou pessoa não encontrada: "Empresa ou pessoa não encontrada. Atualize a tela." (texto proposta).
  - Sucesso: tela com o link e botão "Copiar link".
- Texto: o link é mostrado uma vez. Se o analista perder o link, usa "Gerar novo link" no detalhe (1.4).

### 1.4 Detalhe da admissão

- Rota do frontend: `/admissoes/:id` (proposta).
- Dados exibidos (AdmissaoDetalheDto):
  - Cabeçalho: nome da pessoa, empresa, cargo, data de início, dias até o início, status.
  - Dados da pessoa (`pessoa`): CPF, RG, nascimento, endereço, telefone. Campos vazios aparecem como "Ainda não preenchido".
  - Lista de documentos (`documentos`): tipo, obrigatório, status, tamanho, data de envio.
- Ações por documento:
  - Aprovar: `POST /admissoes/:id/documentos/:docId/aprovar` (só para ENVIADO).
  - Marcar ilegível: `POST /admissoes/:id/documentos/:docId/ilegivel` (para ENVIADO ou APROVADO, enquanto a admissão não está COMPLETA).
  - Ver arquivo: `GET /admissoes/:id/documentos/:docId/arquivo` (abre em nova aba ou baixa; o arquivo sai com `Content-Disposition: attachment`).
- Ações da admissão:
  - Gerar novo link: `POST /admissoes/:id/link`. Mostra o novo link uma vez e avisa que o link anterior deixa de valer na hora. Oculto se COMPLETA ou CANCELADA.
  - Cancelar admissão: `POST /admissoes/:id/cancelar`. Pede confirmação em duas etapas (texto a definir). Oculto se COMPLETA ou CANCELADA.
- Regras de tela:
  - Documento PENDENTE: mostrar "Falta" (o analista não aprova nem marca nada).
  - Documento APROVADO: mostrar "Aprovado" com data e quem conferiu (`conferidoEm`; quem conferiu não está no contrato, lacuna).
  - Admissão COMPLETA: sem botões de ação, só leitura e a mensagem "Admissão completa. Não há mais ações nesta admissão."
- Estados:
  - Carregando: esqueleto.
  - Não encontrada: "Admissão não encontrada." (404).
  - Erro genérico: botão tentar de novo.
  - Conflito (409) ao agir: mostrar a mensagem da API e recarregar o detalhe.

### 1.5 Empresas

- Rota do frontend: `/empresas` (proposta).
- Dados exibidos (EmpresaDto): nome, CNPJ (formatar na tela), data de cadastro.
- Ações:
  - Listar: `GET /empresas` (paginação).
  - Cadastrar (só ADMIN): `POST /empresas` (nome, CNPJ). Mostrar erro de CNPJ inválido ("CNPJ inválido") sem repetir o valor digitado.
  - Abrir detalhe: `GET /empresas/:id`.
- Estados: vazio ("Nenhuma empresa cadastrada."), carregando, erro.
- Para ANALISTA: sem botão de cadastrar, sem editar modelo.

### 1.6 Modelo de documentos da empresa

- Rota do frontend: `/empresas/:id/modelo` (proposta).
- Dados exibidos (ItemModeloDto[]): tipo (rótulo da lista do CONTRATO 2.3), obrigatório (sim ou não).
- Ações (só ADMIN):
  - Ler: `GET /empresas/:id/modelo`.
  - Salvar: `PUT /empresas/:id/modelo` com a lista inteira (a API substitui tudo).
- Regras de tela: não pode salvar lista vazia; avisar que a mudança vale só para admissões novas.
- Estados: carregando, erro, salvo (confirmação discreta).
- ANALISTA: tela só de leitura, sem botão de salvar.

## 2. Área do candidato (link)

Sem login. Usa só o token do link. O candidato nunca vê a palavra "aprovado". Os status que ele vê são Enviado, Falta e Ilegível.

### 2.1 Link inválido

- Rota do frontend: `/app/admissao/:token` (o token é a última parte da URL).
- Quando: a API responde 404 com `{"message":"link invalido"}` (qualquer motivo: expirado, revogado, errado).
- Mostra: uma tela só, "Este link não está mais disponível. Fale com o RH da empresa para receber um novo." Sem dizer o motivo.
- Ações: nenhuma. (Sem botão que leve ao painel.)
- Regras de tela: nunca mostrar o token na tela nem no título da página.

### 2.2 Abertura e carregamento

- Rota do frontend: `/app/admissao/:token`.
- Ação: `GET /publico/admissao` com o token no cabeçalho `x-link-token` (o frontend nunca manda o token em URL da API).
- Estados: carregando (tela neutra, sem nome da pessoa), erro de rede ("Não foi possível abrir agora. Tente de novo.").

### 2.3 Dados da admissão (topo)

- Dados exibidos (AdmissaoPublicaDto): nome da empresa (`empresaNome`), cargo (`cargo`), dias até o início (`diasAteInicio`).
- Texto dos dias: "Início em 14 dias." / "Início hoje." / "Início foi há 2 dias." (para valor negativo, texto a definir).
- Se `aberta` for false: mostrar a tela 2.6 (admissão fechada), sem formulário.

### 2.4 Formulário de dados pessoais

- Campos (PUT /publico/admissao/dados), todos obrigatórios:
  - CPF (`cpf`): máscara na tela; a API aceita com ou sem máscara.
  - RG (`rg`).
  - Data de nascimento (`nascimento`, AAAA-MM-DD ou seletor de data).
  - Endereço (`endereco`).
  - Telefone (`telefone`).
- Campo "Nome" aparece só como leitura (vem de `dados.nome`).
- Ação: salvar com `PUT /publico/admissao/dados`. A resposta traz a admissão atualizada.
- Regras de texto: erro de CPF mostra "CPF inválido. Confira os números." sem repetir o valor. Data no futuro: texto a definir.
- Estados: carregando (botão desabilitado); salvo (confirmação); erro 409 ("Esta admissão já foi fechada. Não é mais possível alterar.") e 404 (tela 2.1).

### 2.5 Lista de documentos (envio e reenvio)

- Dados exibidos (`documentos` de AdmissaoPublicaDto): nome do tipo (rótulo do CONTRATO 2.3), se é obrigatório, situação.
- Situação e texto que o candidato vê:
  - `FALTA`: "Falta" (botão Enviar).
  - `ENVIADO`: "Enviado" (botão Reenviar, enquanto a admissão aceitar envio).
  - `ILEGIVEL`: "Ilegível" (botão Reenviar, com aviso: "Envie uma foto mais nítida ou um arquivo legível.").
- Opcionais (FOTO_3X4, TITULO_ELEITOR por padrão) mostram "(opcional)" ao lado.
- Ação: `PUT /publico/admissao/documentos/:tipo` como `multipart/form-data`, campo `arquivo`.
- Regras de envio na tela (antes de chamar a API, como ajuda; a API é quem decide):
  - Aceitar PDF, JPEG e PNG.
  - Limite de 5 MB: mensagem "Arquivo maior que 5 MB. Envie um arquivo menor."
  - Arquivo vazio: "Arquivo vazio. Escolha outro."
  - Tipo não aceito (415): "Formato não aceito. Envie PDF, JPG ou PNG."
- Estados por documento: enviando (barra ou spinner), enviado, erro (mensagem da regra acima).
- Estados da lista: carregando (esqueleto); vazia (não deveria acontecer; mostrar "Nenhum documento para enviar. Fale com o RH."); erro.
- Quando a admissão está fechada: desabilitar todos os botões de envio.

### 2.6 Admissão fechada

- Quando: `aberta` é false na resposta, ou a API devolve 409 `admissao fechada` numa escrita.
- Texto: "Recebemos seus dados. Não é mais preciso enviar nada por aqui. Fale com o RH se tiver dúvida." (texto a validar pelo dono).
- Ação: nenhuma.

### 2.7 Confirmação

- Quando: todos os obrigatórios estão ENVIADO e os dados foram salvos (situação calculada na tela a partir de `documentos` e de `dados`; a API não manda um "finalizado" separado).
- Texto: "Tudo certo. Seu RH vai conferir os documentos." Sem a palavra "aprovado".
- Ação: nenhuma; a pessoa pode voltar e reenviar se o RH pedir (texto a definir).

## 3. Ações e rotas (conferência)

Cada ação das telas acima aponta para uma rota do CONTRATO-R1.md:

| Ação | Tela | Rota |
|---|---|---|
| Entrar | 1.1 | `POST /auth/login` (R0) |
| Renovar sessão | 1.1 | `POST /auth/renovar` (R0) |
| Sair | 1.1 | `POST /auth/sair` e `POST /auth/sair-de-todos` (R0) |
| Listar admissões | 1.2 | `GET /admissoes` |
| Abrir admissão | 1.2, 1.4 | `GET /admissoes/:id` |
| Listar empresas | 1.3, 1.5 | `GET /empresas` |
| Buscar pessoa | 1.3 | `POST /pessoas/buscar` |
| Criar pessoa | 1.3 | `POST /pessoas` |
| Criar admissão | 1.3 | `POST /admissoes` |
| Aprovar documento | 1.4 | `POST /admissoes/:id/documentos/:docId/aprovar` |
| Marcar ilegível | 1.4 | `POST /admissoes/:id/documentos/:docId/ilegivel` |
| Ver arquivo | 1.4 | `GET /admissoes/:id/documentos/:docId/arquivo` |
| Gerar novo link | 1.4 | `POST /admissoes/:id/link` |
| Cancelar admissão | 1.4 | `POST /admissoes/:id/cancelar` |
| Criar empresa | 1.5 | `POST /empresas` |
| Detalhe da empresa | 1.5 | `GET /empresas/:id` |
| Ler modelo | 1.6 | `GET /empresas/:id/modelo` |
| Salvar modelo | 1.6 | `PUT /empresas/:id/modelo` |
| Abrir link do candidato | 2.2 | `GET /publico/admissao` |
| Salvar dados do candidato | 2.4 | `PUT /publico/admissao/dados` |
| Enviar ou reenviar documento | 2.5 | `PUT /publico/admissao/documentos/:tipo` |

## 4. Pontos em aberto (para o dono)

1. Nomes das rotas do frontend do painel (/login, /admissoes, etc.) são proposta.
2. Busca de admissão por nome: o contrato não tem; decidir se entra no R1 ou fica para depois.
3. Quem conferiu cada documento (`conferidoPor`): o detalhe da admissão não traz esse nome no contrato.
4. Texto da confirmação e da tela de admissão fechada: precisa de revisão do dono.
5. Tela do candidato com cookie de analista no mesmo navegador: ver CONTRATO-R1.md, ponto 8.
