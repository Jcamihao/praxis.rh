# Implantação assistida por empresa (checklist em dias)

Data: 2026-12-19. Para quem conduz a implantação (dono ou pessoa de apoio). Cada empresa do piloto passa por este checklist. Uma empresa por vez.

Comandos citados existem em `backend/package.json` e `backend/src/ferramentas/`. Rodar sempre no ambiente de produção só depois dos bloqueios de dado real resolvidos (`README.md`).

## Pré-requisitos (antes do dia 0)

- [ ] Termo de piloto assinado (`condicoes-do-piloto.md`).
- [ ] DPA assinado (`docs/legal/dpa-contrato-de-tratamento-de-dados.md`).
- [ ] Nome de um ADMIN responsável e um substituto, com e-mail de trabalho.
- [ ] Backup diário instalado na VPS e uma restauração testada (`docs/OPERACAO.md`, seções 2 e 4).
- [ ] Cópia da chave mestra guardada fora da VPS (`docs/OPERACAO.md`, seção 6).
- [ ] Canal de suporte e horário definidos (`suporte-e-operacao.md`).
- [ ] Empresa avisada da data e da duração.
- [ ] Lista de módulos do piloto decidida (Starter Pack; extras só se pedidos).

## Dia 0: criar a conta

1. Criar a conta pelo terminal, sem extras, com teste só se o piloto for de teste (senão omitir `--teste-dias`):
   `npm run escritorio:criar -- --nome "<nome da empresa>" --email "<e-mail do ADMIN>" --nome-admin "<nome do ADMIN>" [--enviar]`
   - `--teste-dias` só vale sem `--extras` (`criar-escritorio.ts`).
   - `--enviar` manda o convite por e-mail. Exige `PRAXIS_RH_URL_APP` no ambiente.
   - Sem `--enviar`, o link sai só na saída do terminal. Não colar o link em chat nem em planilha.
2. Conferir na saída: id da conta criada (guardar no registro do dono, fora do repositório) e o estado do ADMIN (pendente até aceitar o convite).
3. Ligar extras só se contratados: `npm run escritorio:modulo -- --escritorio <uuid> --ligar FOLHA` (ou `DP`). Extra só liga com o Starter completo (HANDOFF, fatia 1b).

## Dia 0 a 1: convidar usuários

- O ADMIN aceita o convite em até 72 horas, link de uso único (HANDOFF, fatia 1a).
- Demais usuários: `npm run escritorio:convite -- --escritorio <uuid> --email <e-mail> [--enviar]`.
- Tela de usuários e aceite de convite no front: **está na develop, não na v0.5.9** (`README.md`, bloqueio 9). Se não estiver publicada, o convite de quem não é ADMIN depende de terminal ou API. Decidir antes do dia 0.
- Limite de convites: 3 reenvios por hora (HANDOFF, fatia 2). Não reenviar em rajada.

## Dia 1: cadastro da estrutura

1. ADMIN entra e confere o nome da conta.
2. Cadastrar as empresas-cliente (CNPJ, nome). Tela de empresas: `docs/APP.md`.
3. Cadastrar cargos e áreas mínimas que a empresa usa. Conferir que nenhum dado de teste ficou.
4. Confirmar quais usuários acessam quais módulos (padrão negar: usuário sem módulo não vê a tela; HANDOFF, fatia 3c).

## Dia 1 a 3: carga de pessoas (ponto crítico)

**Não existe importação de pessoas por planilha.** Conferido em `backend/src` e `frontend/src`:

- Não há rota de importação. As rotas de pessoas são `POST /pessoas`, `POST /pessoas/buscar` e `POST /pessoas/:id/vinculos` (`backend/src/pessoas/pessoas.controller.ts`, linhas 53, 65, 148).
- A busca por "importar", "planilha", "csv" e "upload" acha só exportação de CSV (`backend/src/exportacao/`, `csv-admissao.ts`) e upload de documento de candidato (`backend/src/publico/triagem-upload.guard.ts`).

Efeito: a empresa cadastra cada pessoa a mão. Para 30 pessoas, é trabalho de uma tarde. Para mais de 100, vira bloqueio.

Decisão para o dono (DECISAO PENDENTE DO DONO): cadastrar a mão no piloto (opção recomendada para até 50 pessoas, sem produto novo) ou criar importação de pessoas antes do piloto (necessária acima disso).

### Desenho mínimo da importação (item de produto, NÃO implementado)

Proposta para o dono decidir. Não implementar sem decisão.

- **Formato:** CSV em UTF-8, separador ";", cabeçalho na primeira linha. Sem macros, sem planilha com fórmula.
- **Colunas mínimas:** nome, cpf, data de nascimento, empresa (CNPJ), cargo, data de admissão, área (opcional), gestor (e-mail do gestor, opcional). Colunas extras são recusadas, não ignoradas.
- **Validação:** cada linha é checada antes de gravar (CPF com dígito, data real, CNPJ de uma empresa já cadastrada, cargo não vazio). Limite de linhas por arquivo (hipótese: 500).
- **Ensaio:** a primeira passada só valida e devolve o relatório. Gravação só em uma segunda ação explícita.
- **Relatório de erros:** arquivo CSV com a linha original, o número da linha e o motivo, sem repetir dado além do necessário.
- **Idempotência:** chave de negócio (CPF + empresa). Reenvio do mesmo arquivo não duplica; linha já existente vira "ignorada" no relatório.
- **Recibo:** a gravação devolve o que foi persistido (quantas linhas, quais ids). Confirmação não depende de consulta posterior. Três resultados: persistiu, não persistiu comprovadamente, resultado desconhecido (nesse caso, não repetir e orientar a conferir a tela).
- **Cifra:** CPF e demais campos sensíveis cifrados como os demais dados do sistema (confirmar o padrão atual em `backend/src` antes de desenhar; NAO verificado neste documento quais campos já são cifrados).
- **Isolamento (RLS):** a importação roda no contexto do escritório do usuário autenticado. A identidade vem do token, nunca do arquivo.
- **Auditoria:** uma linha em `Auditoria` por lote, com contagem, sem o conteúdo das linhas.
- **Teste:** arquivo com linha válida, linha inválida, duplicada, de outra empresa e de outro escritório. Teste de RLS: o arquivo não grava em outra conta.

## Dia 2 a 5: treinamento (1 hora por papel)

| Papel | Conteúdo (1 hora) |
|---|---|
| ADMIN | Visão geral, usuários e convites, empresas, o que é "pendência", onde pedir suporte |
| ANALISTA (RH) | Admissão ponta a ponta, pessoas, férias e ausências, ponto por exceção, lembretes |

O papel GESTOR não existe no enum `Papel` do schema (só `ADMIN` e `ANALISTA`, `backend/prisma/schema.prisma`, linhas 11 a 14). Não treinar esse papel no piloto.

Regras do treinamento:
- Uma pessoa de cada vez, ou grupo pequeno. Tela compartilhada.
- Usar dado fictício no treinamento. Nunca dado real de pessoa da empresa.
- Terminar com uma tarefa real da empresa, feita pela própria pessoa.
- Entregar um resumo de uma página (sem dado pessoal) e o canal de suporte.

## Primeira semana (dias 1 a 7)

- Admissões reais começam no dia 3, depois da carga de pessoas conferida.
- Conferir todo dia, por 5 minutos, o registro de erros e o log do suporte.
- Pedir um relato curto por dia ao ADMIN: o que travou, o que foi fácil.
- Registrar cada pedido ou dúvida em `aprendizado-e-feedback.md`.
- Sem mudança de configuração sem avisar a empresa.

## Segunda semana (dias 8 a 14)

- Ponto registrado para o período inteiro da semana, pelo menos um dia de ajuste.
- Primeira entrevista de 15 minutos (`aprendizado-e-feedback.md`).
- Conferir pendências abertas e resolvidas.
- Confirmar que o ADMIN substituto consegue entrar.
- Rever o uso com `metricas-e-criterios.md`.

## Critério de "implantado"

A empresa está implantada quando **todos** os itens são verdadeiros:

- [ ] Todos os usuários previstos aceitaram o convite (ou o dono registrou quem não aceitou e por quê).
- [ ] Pessoas cadastradas conferem com a lista da empresa (conferência por amostra de 10 registros).
- [ ] Pelo menos 3 admissões concluídas no sistema, ponta a ponta.
- [ ] Pelo menos um ciclo de ponto registrado, com ajuste tardio feito por alguém do RH.
- [ ] ADMIN e substituto entraram sozinhos.
- [ ] Treinamento feito para cada papel previsto.
- [ ] Canal de suporte usado ao menos uma vez, ou a empresa confirmou que sabe usar.

## NAO verificado

- Se a tela de convite e de usuários está publicada (bloqueio 9 de `README.md`).
- Tempo real de carga manual: estimativa, não medida.
- Nenhum teste de implantação com empresa real foi feito.
