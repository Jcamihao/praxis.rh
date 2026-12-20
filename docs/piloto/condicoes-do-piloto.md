# Condições do piloto (rascunho para o advogado)

Data: 2026-12-19. **RASCUNHO. Não enviar a empresa alguma antes da revisão do advogado e da decisão do dono.** Itens marcados DECISAO PENDENTE DO DONO não têm valor definido aqui.

## 1. Partes e papéis

- Contratada: praxis.rh (nome e CNPJ da pessoa jurídica: DECISAO PENDENTE DO DONO, NAO verificado neste documento).
- Contratante: a empresa cliente.
- Papéis na LGPD, como dito em `docs/legal/README.md`: a empresa é controladora dos dados de candidatos e colaboradores; o praxis.rh é operador, por instrução dela. Confirmação pelo advogado: pergunta 1 de `docs/legal/README.md`.

## 2. Prazo

- Duração sugerida: **60 dias** (plano, Frente 6). Motivo: ciclo de uma admissão e de um fechamento de ponto mensal.
- Início: na data da assinatura e da implantação. Termo com data de início e de fim.
- Renovação: não automática. Só por novo acordo por escrito.

## 3. Preço e cobrança

- Preço do piloto: DECIDIDO (dono, 2026-12-19, "recomendação"): preço simbólico ou grátis nos primeiros meses, só para ganhar casos reais. Valor exato: DECISAO PENDENTE DO DONO. Não há valor neste documento.
- Opção recomendada: valor fixo mensal por conta, com prazo fechado e o mesmo valor informado por escrito para a versão paga depois. Motivo: evita o cliente achar que o preço do piloto é o preço final, e evita cobrança surpresa.
- Como cobrar sem gateway: DECIDIDO (dono, 2026-12-19, "recomendação"): cobrança manual por PIX ou boleto, sem gateway. Opção recomendada: PIX com recibo emitido pelo dono, mensal, com data de vencimento escrita no termo. Sem cartão recorrente no piloto.
- Nota fiscal: DECISAO PENDENTE DO DONO. Confirmar com o contador se o piloto exige nota e em qual forma.
- Inadimplência: o termo deve dizer o que acontece se atrasar. Sugestão para o advogado: aviso escrito e pausa de novas admissões. **Não** sugerir bloqueio do acesso aos dados como sanção; o dado do cliente deve ficar acessível para exportação.

## 4. O que está incluso

- Uso do Starter Pack: Início, Admissões, Empresas, Pessoas, Ponto, Ausências e Lembretes (`docs/APP.md`). O plano (`docs/superpowers/plans/2026-12-19-prontidao-comercial.md`) cita Pessoas, Admissão, Férias e Ponto. **Conferir a lista antes de enviar** (divergência entre os dois documentos).
- Até 2 usuários ADMIN e a quantidade de usuários que o dono definir (DECISAO PENDENTE DO DONO).
- Implantação assistida (`implantacao-assistida.md`), com um treinamento de 1 hora por papel.
- Suporte pelo canal definido em `suporte-e-operacao.md`, em horário a definir.
- Uma reunião semanal de 30 minutos durante o piloto (anotações viram backlog).
- Backup diário do banco, quando instalado (bloqueio 1 de `README.md`). Não prometer antes de instalado.
- Devolução dos dados ao fim (seção 9).

## 5. O que NÃO está incluso (dizer com clareza, por escrito)

- **Não substitui assessoria contábil, jurídica nem de segurança do trabalho.** O sistema não afirma norma trabalhista nem tributária. As regras de cálculo e de fechamento estão em validação com profissionais (`docs/validacoes/`).
- Folha de pagamento, cálculo de rescisão e exportação para contabilidade: **fora do piloto**, salvo pedido escrito e uso explícito. Essas regras têm perguntas abertas ao advogado e ao contador.
- Desconto em folha (uniforme, plano de saúde) e PIX como dado de pagamento: **fora do piloto**. Não existem no código (`docs/validacoes/README.md`, divergências).
- **Sem integração oficial com eSocial.** Busca em `backend/src` por "esocial" acha só nomes de passos de checklist e comentários (`backend/src/dp/regras/checklist.ts`, `backend/src/folha/custos.service.ts:12`). Não há envio ao eSocial. O sistema não transmite nenhum evento.
- Importação de pessoas por planilha: não existe (ver `implantacao-assistida.md`).
- Assinatura digital com validade jurídica: não é o escopo do piloto.
- Relatório do dossiê e de desligamento como peça jurídica: o sistema organiza informação, não emite documento legal.
- **Sem SLA numérico.** Prazo de resposta é meta de atendimento, não garantia (ver `suporte-e-operacao.md`).
- Disponibilidade garantida: não prometer percentual de uptime.
- Customização de tela, integração com outros sistemas, migração de dados históricos além do combinado.

## 6. Obrigações da empresa

- Indicar um ADMIN responsável e um substituto.
- Ser controladora: obter base legal e informar os colaboradores e candidatos sobre o tratamento (aviso ao candidato no app é apoio, não substitui a responsabilidade dela).
- Não enviar dado além do necessário para o cadastro (minimização).
- Comunicar incidentes que perceber, pelo canal definido.
- Usar a participação nas reuniões semanais e responder à entrevista de 15 minutos.

## 7. Obrigações da praxis.rh

- Tratar os dados somente para prestar o serviço, por instrução da empresa.
- Manter medidas de segurança do sistema (cifra de campos sensíveis, isolamento por empresa), descritas em `docs/legal/` no que for verificado.
- Avisar a empresa de incidente que envolva os dados dela, conforme `docs/legal/incidentes-e-ripd.md`. Prazo de aviso: DECISAO PENDENTE DO DONO (o advogado define).
- Não usar os dados para treinar outros produtos. Confirmar com o advogado antes de escrever isso.
- Não compartilhar dados com terceiros além dos subprocessadores listados em `docs/legal/subprocessadores.md` (VPS, Resend e GitHub; parte NAO verificada).

## 8. Documentos que assinam

| Documento | Quem assina | Estado |
|---|---|---|
| Termo de piloto (este documento, em forma de contrato) | Empresa e praxis.rh | Rascunho. Advogado revisa |
| DPA (contrato de tratamento de dados) | Empresa e praxis.rh | Modelo em `docs/legal/dpa-contrato-de-tratamento-de-dados.md`, com campos a preencher |
| Política de privacidade e termos de uso | Publicação, não assinatura | Rascunho em `docs/legal/` |

Assinar o DPA **antes** do primeiro cadastro com dado pessoal.

## 9. Encerramento e devolução dos dados

- Ao fim do piloto (ou no não renovado), a empresa pede a exportação dos dados dela por escrito. O formato é CSV (há exportação de admissão em `backend/src/exportacao/`; a exportação completa de todas as entidades **NAO verificado**).
- Prazo para devolver: DECISAO PENDENTE DO DONO (sugestão: 15 dias úteis, hipótese).
- Depois da devolução, eliminação dos dados da conta. Hoje **não há rotina de eliminação** (`docs/legal/retencao-e-eliminacao.md`). Até a rotina existir, a eliminação é feita por procedimento manual do dono, registrado. O advogado precisa dizer se isso basta.
- Backups: o dado sai dos backups só quando os backups vencem na rotina de retenção (14 diários e 8 semanais, em `docs/OPERACAO.md`). Dizer isso no termo, como já prevê a pergunta 7 de `docs/legal/README.md`.
- Trilha de auditoria: a decisão de manter ou eliminar é DECISAO PENDENTE DO DONO (`docs/legal/retencao-e-eliminacao.md`).

## 10. Confidencialidade e propriedade

- Cláusula de confidencialidade mútua (texto para o advogado).
- Dados da empresa continuam dela. O sistema e o código continuam da praxis.rh.
- Uso de nome da empresa como referência: só com autorização escrita.

## 11. Limitação de responsabilidade e foro

- Limitação de responsabilidade: texto a definir pelo advogado (pergunta 8 de `docs/legal/README.md`).
- Foro: DECIDIDO (dono, 2026-12-19, "recomendação"): sede do praxis.rh [CIDADE/UF: A PREENCHER]; a confirmar com o advogado (`docs/legal/termos-de-uso.md`).

## 12. Perguntas objetivas para o advogado

1. O termo de piloto pode ser um contrato de prazo fechado, sem renovação automática? Qual texto seguro?
2. A regra de inadimplência (pausa de admissões, sem bloqueio de dados) está adequada?
3. O prazo de devolução e de eliminação (seção 9) basta sem rotina automática?
4. Cláusula de não uso para treinar outros produtos: é necessária, e qual texto?
5. Confirmar a divisão de papéis em `docs/legal/README.md` no contexto do piloto.
6. Aviso de incidente ao cliente: qual prazo escrever?

## NAO verificado

- Nenhum valor, prazo de pagamento ou forma de cobrança foi validado pelo dono.
- Nenhum texto foi revisado por advogado.
- Lista de módulos do Starter Pack: divergência entre `docs/APP.md` e o plano (ver seção 4).
