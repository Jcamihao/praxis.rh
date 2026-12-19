# Seleção de empresas para o piloto

Data: 2026-12-19. Público: dono (quem aborda) e quem for conduzir a conversa. Empresas são sempre de **RH de empresa**: o produto é um RH para empresas. Não escreva "escritório de contabilidade" em nenhum material. Escritório é só o nome interno da conta (`escritorioId`).

## Perfil ideal

| Critério | Ideal | Por quê |
|---|---|---|
| Porte | 30 a 300 colaboradores (HIPÓTESE, a validar) | Admissão e ponto dão ganho visível; acima disso o escopo cresce |
| Quem fala | Gestor de RH, coordenador de RH ou dono de empresa pequena que faz o RH | Quem decide a rotina e sente a dor |
| Dor | Admissão com papel perdido, documentos por e-mail, ponto em planilha, férias no caderno | O piloto testa essas dores |
| Operação atual | Usa planilha ou sistema simples, sem integração obrigatória | Sem exigência de integração oficial (o produto não tem integração com eSocial) |
| Folha | Terceirizada (contador externo) ou não precisa do produto para folha | Folha no praxis não é o escopo inicial |
| Abertura | Aceita 1 conversa por semana de 15 min e relata problema | Sem feedback o piloto não ensina nada |
| Pessoas | Tem poucas dezenas de pessoas para cadastrar na primeira semana | Ver carga manual em `implantacao-assistida.md` |

## Critérios de exclusão

- Quer folha completa, integração com eSocial ou com sistema de ponto próprio na primeira semana.
- Precisa de assinatura digital com validade jurídica como requisito de entrada (não é o escopo do produto hoje).
- Trata dado de saúde em volume alto sem RIPD revisado (`docs/legal/incidentes-e-ripd.md`).
- Quer SLA numérico por escrito (não há SLA definido; ver `condicoes-do-piloto.md`).
- Não tem ADMIN que possa responder pela empresa (LGPD: a empresa é controladora).
- Empresa com dado sensível de terceiros fora do escopo (ex.: dado de clientes finais).
- Concorrente direto do produto, ou empresa que quer o código ou dados para outro fim.
- Conhecido como inadimplente ou sem condição de pagar o piloto.

## Como abordar

1. Lista de 10 a 15 empresas da rede do dono. Ordenar pelo perfil acima.
2. Primeiro contato pessoal ou por mensagem curta, do dono. Sem disparo em massa.
3. Pedir 20 minutos. Não mandar material longo antes da conversa.
4. Marcar a conversa e enviar só o roteiro de descoberta (lista abaixo), se pedirem.
5. Se houver interesse, enviar `condicoes-do-piloto.md` (versão revisada pelo advogado).

## Roteiro de conversa (20 minutos)

| Tempo | Bloco | O que fazer |
|---|---|---|
| 0 a 2 min | Abertura | Quem é o dono, o que é o produto (RH para empresas), o que é o piloto (aprender juntos, não venda pronta) |
| 2 a 10 min | Descoberta | Fazer as perguntas abaixo. Ouvir mais que falar |
| 10 a 15 min | Demonstração curta | Só o que responde a uma dor citada. Admissão ou ponto, conforme a dor. Não mostrar o que não foi pedido |
| 15 a 18 min | Condições | Dizer com clareza o que está incluso e o que não está (ver `condicoes-do-piloto.md`). Dizer que o produto está em fase de piloto |
| 18 a 20 min | Próximo passo | Combinar: sim, não ou "pensar". Se sim, marcar a conversa de implantação |

Não prometer prazo, funcionalidade nem preço nesta conversa, a não ser o que já está nas condições aprovadas.

## Perguntas de descoberta

1. Quantas pessoas vocês cadastram hoje e quantas entram ou saem por mês?
2. Como é a admissão hoje, do primeiro contato até o primeiro dia? Quem faz cada passo?
3. Onde ficam os documentos dos candidatos e dos colaboradores? Quem tem acesso?
4. Como o ponto é controlado? Quem fecha o mês e com que ferramenta?
5. Como são controladas as férias e os afastamentos? Quantas vezes por ano algo se perde?
6. Quem na empresa usaria o sistema todo dia? Quem só consultaria?
7. Quem decide a compra de um sistema de RH? Quem mais precisa aprovar?
8. Hoje existe contador ou assessoria que cuida da folha? Como eles recebem os dados?
9. Vocês já usaram algum sistema de RH? O que faltou ou o que incomodou?
10. Se o sistema resolvesse só uma dor, qual seria?
11. Quanto tempo por semana a equipe gasta nessa dor hoje?
12. Vocês topariam uma conversa de 15 minutos por semana durante o piloto?

Não pedir CPF, salário, dado de saúde ou cópia de documento durante a descoberta. Não há necessidade disso para decidir o piloto.

## Como registrar

Uma linha por empresa em um registro do dono (planilha ou arquivo fora do repositório). Campos:

- Data do primeiro contato e canal.
- Porte (faixa de colaboradores, sem nome de pessoa).
- Papel do contato e se é ADMIN possível.
- Dor principal, em uma frase.
- Resposta: sim, não, pensar. Motivo, se não.
- Próximo passo e data.
- Se houve exclusão, qual critério.

Não registrar dado pessoal de colaborador nesse registro.

## NAO verificado

- O porte ideal (30 a 300) é hipótese, não dado de mercado.
- Não há lista de empresas nem contato definido. O dono escolhe.
