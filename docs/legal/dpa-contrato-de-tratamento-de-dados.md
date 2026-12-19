> **RASCUNHO para revisão do advogado; não publicar sem revisão.** Data de referência: 2026-12-19. Referências à LGPD (Lei 13.709/2018): NAO verificado: conferir texto da lei.

# Contrato de tratamento de dados (DPA) entre a empresa cliente e o praxis.rh

Modelo para assinatura com cada empresa cliente. Campos entre colchetes devem ser preenchidos antes da assinatura. Este modelo não substitui revisão do advogado.

**Partes**

- CONTROLADORA: [A PREENCHER: razão social, CNPJ, endereço, representante legal e cargo].
- OPERADOR: praxis.rh, [A PREENCHER: razão social e CNPJ do praxis.rh], e-mail tech.praxis.hq@gmail.com, site praxishq.com.br.

**Encarregado:** Controladora: [A PREENCHER]. Operador: [NOME DO ENCARREGADO: A PREENCHER], tech.praxis.hq@gmail.com (decidido pelo dono em 2026-12-19: o próprio dono, no piloto).

## 1. Objeto

1.1. O operador trata dados pessoais de candidatos e colaboradores da controladora, em nome dela, para prestar o serviço de gestão de RH contratado (módulos: [A PREENCHER: lista de módulos contratados]).

1.2. Categorias de titulares: [A PREENCHER: candidatos, colaboradores, dependentes de colaboradores, desligados].

1.3. Categorias de dados: as listadas em docs/legal/inventario-de-dados.md, inclusive dados financeiros e dados de saúde ocupacional.

1.4. Duração: enquanto durar o contrato de serviço, e depois conforme a seção 8.

## 2. Instruções da controladora

2.1. O operador trata os dados somente conforme as instruções documentadas da controladora, que são o uso do sistema e este contrato.

2.2. Se o operador entender que uma instrução viola a lei, avisa a controladora por escrito.

2.3. A controladora responde pela base legal, pelo aviso ao titular e pela legalidade da coleta.

## 3. Confidencialidade

3.1. Os dados são acessados só por pessoas autorizadas pelo operador, que assumem dever de sigilo. [Marcar: NAO verificado: quem tem acesso administrativo ao servidor e ao banco, e se há termo de sigilo assinado.]

3.2. O acesso às contas da controladora segue os papéis cadastrados por ela no sistema.

## 4. Segurança

4.1. O operador aplica medidas técnicas e administrativas adequadas, descritas no Anexo A: cifra de campos sensíveis, controle de acesso por papel, separação de dados por conta, registro de ações e limite de tentativas de login. Cópias de segurança: só quando a rotina estiver instalada no servidor (Anexo A).

4.2. Campos ainda não cifrados estão listados no Anexo A. Ajustes de cifra são feitos conforme o plano de segurança do operador.

## 5. Subcontratação (subprocessadores)

5.1. A controladora autoriza os subprocessadores listados em docs/legal/subprocessadores.md.

5.2. Mudança de subprocessador será avisada à controladora com [A PREENCHER: prazo de aviso prévio] de antecedência, com a chance de se opor por motivo razoável.

5.3. O operador responde perante a controladora pelos subprocessadores que contratar, nos limites da lei.

## 6. Direitos dos titulares

6.1. O operador ajuda a controladora a responder aos pedidos dos titulares (acesso, correção, eliminação, portabilidade), no prazo de [A PREENCHER: prazo] dias, conforme docs/legal/direitos-do-titular.md.

6.2. Pedido recebido diretamente pelo operador é repassado à controladora em até [A PREENCHER: prazo] dias.

## 7. Incidentes

7.1. O operador avisa a controladora sem demora injustificada, e em até [A PREENCHER: horas] horas depois de confirmar um incidente com dados pessoais.

7.2. O aviso contém, no mínimo, o que for conhecido sobre a natureza dos dados, os titulares afetados, as medidas tomadas e as recomendadas (procedimento em docs/legal/incidentes-e-ripd.md).

7.3. A comunicação à ANPD e aos titulares é responsabilidade da controladora (NAO verificado: conferir texto da lei, art. 48).

## 8. Fim do tratamento

8.1. Ao fim do contrato, o operador devolve os dados em formato exportável no prazo de [A PREENCHER: dias].

8.2. Depois da devolução, o operador apaga os dados, salvo o que a lei obrigar a guardar. As cópias de segurança expiram no prazo delas e dado apagado continua nelas até lá. Hoje o apagamento é manual: não há rotina automática (docs/legal/retencao-e-eliminacao.md). [Marcar para o advogado: prazo para apagar.]

8.3. A controladora pode pedir por escrito a eliminação antecipada, sujeita ao que a lei exige guardar.

## 9. Auditoria

9.1. A controladora pode pedir, uma vez por ano, evidências de conformidade (relatórios e respostas a questionário). Auditoria presencial ou remota exige aviso de [A PREENCHER: dias] dias, horário comercial e sigilo sobre dados de outros clientes.

## 10. Responsabilidade

10.1. Cada parte responde pelos danos que causar por descumprir este contrato ou a lei, nos limites do contrato principal.

10.2. [Marcar para o advogado: teto de responsabilidade e exclusões.]

## 11. Transferência internacional

11.1. [Marcar para o advogado e para a confirmação do operador: se algum subprocessador armazena ou acessa dados fora do Brasil. Hoje a localização não está verificada: ver docs/legal/subprocessadores.md.]

## 12. Vigência e foro

12.1. Vigência: a partir da assinatura, pelo prazo do contrato principal.

12.2. Foro: [A PREENCHER; DECISAO PENDENTE DO DONO, ver termos-de-uso.md].

## Assinaturas

Controladora: [A PREENCHER: nome, cargo, data, assinatura].
Operador: [A PREENCHER: nome, cargo, data, assinatura].

## Anexo A: medidas de segurança (resumo verificado no código)

- Cifra AES-256-GCM, com chave derivada por conta (criptografia.service.ts), para: nome, CPF, RG, nascimento, endereço e telefone da pessoa; PIS, dados bancários e dependentes; salário, pensão, vale-transporte e benefício; resultado, emissor e observação do ASO, afastamento e CAT; conteúdo dos documentos; e-mails na fila. A chave mestra fica no ambiente do servidor da aplicação, fora do banco e fora das cópias.
- Campos que NÃO são cifrados: e-mail do candidato, valores calculados de folha (holerite, 13o, rescisão), motivo do desligamento (lista fixa), datas e tipos de ASO, afastamento e CAT, cargo, área, jornada e datas de férias (inventario-de-dados.md, Achados 1, 3, 4, 9).
- Separação de dados por conta aplicada pelo app e por RLS com FORCE em 59 das 61 tabelas (as outras 2 são tabelas globais de regra). O papel administrativo do banco pode acessar qualquer conta; o acesso interno é controlado só por procedimento (NAO verificado).
- Trilha de auditoria somente-acrescentar para o app, sem conteúdo. Ressalva: o papel dono do banco consegue apagar linhas com um desvio previsto para limpeza de teste (retencao-e-eliminacao.md, seção 2.5).
- Limite de tentativas de login por e-mail e IP, em memória, em uma instância.
- Cópias de segurança: scripts de backup diário (desenho de 14 diárias e 8 semanais) e de teste de restauração estão prontos e foram provados em banco descartável, **mas não estão instalados no servidor** (OPERACAO.md, linha 5). Só inclua esta linha no contrato quando estiverem instalados. As cópias não são cifradas como arquivo.
- NAO verificado: monitor externo de disponibilidade, criptografia de disco da VPS, controle de acesso físico do provedor, localização dos dados.
