# Front do candidato (Angular 20): design

Data: 2026-12-04. Status: aguardando aprovação do dono. Tamanho: mudança média, que reaproveita a arquitetura já aprovada em `2026-12-03-frontend-analista-design.md` (por isso este é um design curto, sem leitor extra).

## 1. Intenção

O analista já gera o link do candidato (`/app/admissao/<token>`), mas a página que o link abre não existe. Sem ela o fluxo de admissão não fecha. O candidato, sem login, abre o link, confere a admissão, preenche os dados pessoais e envia os documentos, quase sempre pelo celular.

## 2. Objetivos

Telas e regras seguem `docs/TELAS-R1.md` §2 e a API `docs/CONTRATO-R1.md` §6 e §7; o visual segue `Admissão · Candidato` do Claude Design (e Mobile). Este documento não repete esses textos.

1. Abrir o link: carregar `GET /publico/admissao` e mostrar empresa, cargo e dias até o início.
2. Link inválido (404 genérico): tela única, sem dizer o motivo.
3. Formulário de dados pessoais (CPF, RG, nascimento, endereço, telefone) com `PUT /publico/admissao/dados`; nome só leitura.
4. Lista de documentos com envio e reenvio (`PUT /publico/admissao/documentos/:tipo`, multipart, campo `arquivo`), com as regras de tela de TELAS-R1 §2.5.
5. Admissão fechada (`aberta` falso ou 409) e confirmação final.
6. Funcionar bem no celular (coluna única, alvos de 44 px, abrir câmera ou galeria no envio).

## 3. Não-objetivos

Login ou conta do candidato; salvar rascunho local; envio de mensagem; tela de acompanhamento depois de fechada; qualquer mudança de backend (se aparecer necessidade, pare e relate).

## 4. Anti-objetivos

- O candidato ver a palavra "aprovado", o token na tela ou no título da página.
- O token em URL de API, em log, em `localStorage`, `sessionStorage` ou cookie.
- Uma resposta de erro que diga se o link expirou, foi revogado ou nunca existiu.

## 5. Decisões do dono

- **Token fora da barra de endereço (escolha 1 do dono):** ao abrir `/app/admissao/<token>`, a página lê o token, guarda só em memória e troca a URL para `/app/admissao` sem recarregar (`history.replaceState`). Recarregar a página leva à tela de link inválido; o candidato abre o link de novo. Nada do token fica no navegador além da memória da página.

## 6. Minhas decisões (o dono pode reverter)

- **Arquitetura igual à do analista:** nova funcionalidade `funcionalidades/candidato/{dominio,aplicacao,infra,apresentacao}`. Regras puras em `dominio` (máscara e validação de CPF, texto dos dias, tipos e tamanho de arquivo, situação "tudo certo"); casos de uso e porta `RepositorioCandidato` em `aplicacao`; adaptador HTTP em `infra`.
- **Rota fora da moldura do painel:** `/app/admissao/:token` e `/app/admissao` sem topo preto, sem guarda de sessão. Um `TokenDoLink` (serviço em memória) guarda o token; o adaptador o põe no cabeçalho `x-link-token`.
- **Chamadas públicas isoladas da sessão do analista:** não enviam `x-csrf-token` nem cookie (`withCredentials` falso) e nunca disparam a renovação de sessão nem o redirecionamento ao login. Quem abre o link no mesmo navegador do analista não mistura sessões.
- **Sem vazamento por cabeçalho:** `<meta name="referrer" content="no-referrer">` e `<meta name="robots" content="noindex">` no `index.html`, e o servidor de produção deve enviar os mesmos cabeçalhos (o do e2e envia). Título da página fixo ("praxis.rh").
- **Erros:** 404 sempre vira a tela de link inválido; 429 mostra espera por `Retry-After`; 5xx e rede mostram "Não foi possível abrir agora. Tente de novo." com botão; 409 abre a tela de admissão fechada; 413 e 415 usam os textos de TELAS-R1 §2.5; mensagens nunca repetem o valor digitado (CPF).
- **Envio de documento:** validação prévia de tipo (PDF, JPEG, PNG), 5 MB e vazio é só ajuda; quem decide é a API. Um envio por documento de cada vez; botão desativado enquanto envia; reenvio troca o arquivo. O campo de arquivo usa `accept` e `capture` opcional para a câmera no celular.
- **Textos "REVISAR" do design** entram provisórios e vão para a lista do handoff; os textos "a definir" de TELAS-R1 (data no futuro, dias negativos, reenviar depois de fechar) recebem um texto curto meu, listado no handoff para o dono validar.
- **Testes:** unidade nos casos de uso e no domínio; testes de componente por tela; e2e no navegador (celular emulado em 390x844 e desktop) com o fluxo completo contra o backend descartável; mutantes nos casos de uso e no domínio; revisão sonnet. Mesmas regras de máquina leve.

## 7. Abordagens consideradas

1. **Funcionalidade própria no mesmo app Angular, sob `/app/admissao` (escolhida).** Reaproveita build, tokens e componentes visuais; um deploy só. Troca: o candidato baixa o app inteiro; mitigado por carregamento por rota (`loadComponent`), então o pacote do painel não vem junto.
2. App Angular separado para o candidato. Isola mais, mas duplica build, tokens e pipeline, e o link teria outro domínio ou caminho. Não compensa agora.
3. Página estática simples sem Angular. Mais leve, mas foge da regra do dono (Angular, Clean Architecture) e não reaproveita o design.

## 8. Deixado para quem constrói

Nomes de arquivos; forma exata de o `TokenDoLink` ser limpo; componente de envio de arquivo; esqueleto de carregamento; ordem das telas, respeitando: link inválido e abertura, dados, documentos, fechada e confirmação.

## 9. Riscos

- Token na memória: recarregar a página perde o acesso (decisão do dono). O candidato precisa saber abrir o link de novo; o texto da tela de link inválido já diz para falar com o RH.
- Câmera e galeria variam por navegador do celular; o e2e emula só o tamanho de tela, não a câmera real.
- Hospedagem em aberto: o servidor de produção precisa enviar `Referrer-Policy: no-referrer`.
