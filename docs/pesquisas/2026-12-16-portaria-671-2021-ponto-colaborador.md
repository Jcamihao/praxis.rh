# Pesquisa — Portaria MTP 671/2021 e o ponto batido pelo próprio colaborador

**Data:** 16/12/2026
**Status:** Concluída — texto integral conferido em fonte espelho do DOU e no compilado oficial de 2026
**Pergunta:** a planilha `pessoas-ferias-ponto` tinha "Ponto batido pelo próprio
colaborador (Portal do Colaborador) — Aberto (depende da Portaria 671/2021)".
O que a portaria permite, o que exige, e o que isso significa para o Praxis?

## Estado jurídico (isto mudou desde que a nota foi escrita)

A **Portaria MTP 671/2021** foi **amplamente alterada pela Portaria MTP
1.486/2022** (novas redações, incisos e dispositivos inteiros — ex.: o registro
por exceção entrou por ela). O texto de referência hoje é o **Compilado da
Portaria nº 671** publicado pelo MTE no gov.br (versão verificada:
**21/07/2026**). Aviso para quem for citar artigo: existem **duas numerações
circulando** — a do DOU original (11/11/2021), em que o ponto era a **Seção IV,
arts. 72–99** de uma portaria guarda-chuva (CTPS, eSocial, autônomo, RAIS…), e a
do compilado atual, em que o regime geral da jornada aparece renumerado (art. 3º
em diante: art. 9º = exceção, art. 11 = ≥ 100 vínculos) enquanto a parte técnica
dos registradores permanece citada pela numeração antiga (arts. 72–99 +
Anexos). O conteúdo das regras é o mesmo nos dois textos conferidos; ao citar um
artigo para advogado ou fornecedor, conferir sempre contra o compilado do
gov.br — a mesma regra pode aparecer com número diferente.

**Fontes conferidas:**
- Texto integral original (DOU 11/11/2021, p. 217) — espelho em
  `suporte.quarta.com.br/Leis/Portaria671-08112021.htm`;
- Compilado oficial gov.br atualizado em 21/07/2026;
- Compilado de 28/05/2025;
- **"Perguntas e Respostas sobre o Registro Eletrônico de Ponto"** — Q&A oficial
  do MTR publicado em 24/04/2025 (confirma o registro por exceção; o regime de
  certificado, comprovante e DTRC foi conferido direto no corpo da portaria).

## O regime em uma página

**Regra-mãe (CLT art. 74, §§ 2º e 4º):** empresas com **mais de 20 vínculos**
são obrigadas a manter registro formal de jornada (§ 2º). As **demais** podem
adotar **registro por exceção** — anota só afastamentos, férias, feriados e
ausências (§ 4º, criado pela reforma trabalhista, **Lei 13.467/2017**). O
limiar era 10; a MP 1.046/2021 subiu para **20** e virou regra permanente pela
**Lei 14.420/2022** — a nota antiga do plano ("§ 4º — Lei 14.420/2022") estava
certa quanto ao limiar atual.
Abaixo de 20 vínculos **o registro continua existindo**, só que mínimo — e um
software que só anota exceções atende a isso. Acima, não.

**A escolha do meio (arts. 8º–9º do compilado):**
- Meio **alternativo** ao registro (papel, livro, dispositivo não programável) —
  permitido até **20 empregados** no estabelecimento (§ 3º do art. 8º —
    dispositivo da redação atual, ecoando o CLT 74 § 4º).
- **Registro Eletrônico de Ponto** — três tipos (art. 75):
  - **REP-C** — o relógio de ponto físico, equipamento monolítico lacrado com
    avaliação de conformidade **INMETRO** (requisitos no Anexo VIII;
    Portaria 980/2023). Só com ele + programa de tratamento = "sistema
    convencional";
  - **REP-A** — "alternativo": conjunto de equipamentos/programas de registro
    **autorizado por convenção ou acordo coletivo** (art. 77) — utilizável só
    enquanto a norma coletiva estiver vigente, sem ultratividade. É a rota do
    "ponto por celular chancelado pelo sindicato";
  - **REP-P** — software puro (servidor ou nuvem) + coletores de marcação:
    **este é o regime de um "ponto batido no portal do colaborador"** sem CCT
    na mão (art. 78, art. 91 e Anexo IX).

**Tamanhos (art. 11 do compilado):** **≥ 100 vínculos** → obrigado a usar
registro **eletrônico** (não vale papel). Entre 21 e 99 → eletrônico ou os meios
do art. 8º, conforme o caso. A "habilitação" do REP no antigo MTB (Portaria
1.510/2009) morreu com ela: hoje a prova do ponto é o **AFD — Arquivo Fonte de
Dados** (art. 81: todo tipo de registrador deve gerá-lo; de REP-A/REP-P ele é
"prontamente gerado e entregue" quando o Auditor-Fiscal pedir, e o espelho/
relatórios ficam disponíveis ao AFT em até 2 dias — art. 85). Registro fora dos
requisitos não prova nada em fiscalização e ainda rende auto de infração
(CLT 74 § 2º c/c procedimentos da IN MTP 2/2021); o regulamento (Decreto
10.854/2021, art. 31) exige exatamente o que o Anexo IX implementa — vedar
alteração/eliminação e marcação automática, permitir pré-assinalação de
repouso e ponto por exceção.

## O que REP-P exige (o que dói)

REP-P = software que coleta o registro direto do colaborador. A lista abaixo foi
conferida na íntegra nos dois textos (original do DOU — arts. 78/91 + Anexo IX —
e compilado atual, conteúdo idêntico; a obrigação de certificado ICP-Brasil para
o REP-P está na redação vigente do art. 75):

1. **Identificador único** do sistema, vinculado ao CNPJ/CEI do contratante,
   com **certificado de registro de programa no INPI** — requisito de
   existência, não de "melhoria".
2. **Certificado digital ICP-Brasil e-CNPJ tipo A1 por estabelecimento**,
   válido, vinculado ao identificador único. **Sem certificado, o sistema não
   pode operar**; revoga-se na rescisão do contrato com o fornecedor.
3. **Relógio interno** com desvio máximo de **30 segundos em 24 h**,
   sincronização com fonte de hora rastreável e **histórico de todos os
   ajustes**.
4. **Livro-razão de eventos (ARP)**: todo evento (cada batida, ajuste, correção)
   entra em **registro sequencial com NSR por empregado**, **imutável e
   append-only**, cada evento **assinado com hash SHA-256**; o registro de um
   evento só é válido se a cadeia anterior estiver íntegra. **Proibido excluir
   ou editar evento**; proibido permitir registro retroativo **a mais de 12
   meses**.
5. **Comprovante de registro** por batida: PDF com dados do empregador e do
   empregado, NSR, tipo do registro, **o hash do evento** e **assinatura digital
   do sistema**; disponível ao colaborador (é o "Comprovante de Registro de
   Ponto do Trabalhador" do art. 79).
6. **AFD** (art. 81, leiaute do Anexo V) e os relatórios do programa de
   tratamento — Arquivo Eletrônico de Jornada e Espelho de Ponto Eletrônico
   (arts. 83–84); correção de registro só com justificativa do usuário e **sem
   apagar o original** (o evento de correção é mais um no razão).
7. **Atestado Técnico e Termo de Responsabilidade** (Anexo VII) assinado pelo
   responsável técnico e pelo responsável legal da desenvolvedora, entregue a
   cada empresa cliente — a desenvolvedora responde administrativamente pelas
   informações.
8. Infra: backup local e na nuvem, restauração, sincronização de relógio,
   proteção contra acesso não autorizado, manual de procedimentos.

**REP-C (o relógio físico) fica caro de propósito:** avaliação de conformidade
INMETRO (art. 90 + Portaria 980/2023), porta fiscal USB exclusiva do auditor
(art. 81 § 1º), registro e impressão sem retroagir. É por isso que ninguém
em sã consciência fabrica relógio de ponto num SaaS — o caminho de software é o
REP-P (ou o REP-A, se houver CCT).

## Os caminhos possíveis para o Praxis

| Caminho | O que é | Peso |
|---|---|---|
| **A. Não fazer REP** | Praxis continua **importador**: Secullum/thoth gera o ponto válido (AFD → `ponto_daypoint`), o colaborador só **consulta** espelho. Batida no Praxis? Não existe. | Zero. É o estado de hoje. |
| **B. REP-P completo** | Praxis vira sistema de registro homologável: INPI + A1 ICP-Brasil por estabelecimento + ARP append-only com SHA-256 + comprovante PDF assinado + AFD. | Produto inteiro: certificação, jurídico (Atestado), cripto por estabelecimento, arquitetura de livro-razão. Não é sprint. |
| **C. Registro por exceção** | Clientes **≤ 20 empregados**: portal anota só as ocorrências (afastamentos, férias, feriados, faltas) — CLT 74 § 4º, na forma de acordo/CCT. Acima de 20 (§ 2º) não substitui a marcação. | Leve — e é o único "ponto pelo colaborador" lícito para PME pequena sem relógio. |
| **D. REP-A via CCT** | Smartphone/navegador sem os pesos do REP-P, **mas só enquanto houver convenção/acordo coletivo autorizando** (art. 77, vedada ultratividade). | Não é código — é o sindicato do cliente autorizar. Praxis no máximo operacionaliza e caduca junto com a CCT. |
| **E. DTRC** | Transferência de registro (colaborador em campo bate no registrador de outra unidade). Exige contrato e carimbo "Registro por DTRC" no comprovante (Anexo IX). | Só se houver demanda de multi-unidade. |

**Decisão pendente (do dono/advogado, não do código):** qual caminho. A
pesquisa não decide — só mostra que **A é grátis, C é leve e lícito para
clientes pequenos, B é um produto novo**. O que **não** existe: "colaborador
edita o próprio ponto" ou batida livre num sistema que se passa por importador —
registro que não respeita os requisitos (art. 74: nada que desvirtue; Anexo IX:
imutabilidade) **não vale como prova em fiscalização** e ainda vira auto de
infração (CLT 74 § 2º), e quem responde é o empregador.

## Efeito no plano

- O item "Ponto batido pelo próprio colaborador" deixa de ser "Aberto depende
  da 671" e vira **"Aberto — decisão de caminho (A/C/D), jurídica antes de
  técnica"**.
- Se o caminho **C** for escolhido: vira feature pequena no módulo de pessoas
  (anotador de ocorrências para clientes ≤ 20 empregados, alimentando o
  espelho que o Praxis já monta a partir das importações).
- Se **B**: vira outro plano (e possivelmente outro nome de produto), com INPI
  e ICP-Brasil no caminho crítico — não entra no backlog do Praxis atual.
- Nada foi implementado por escolha nenhuma — a pesquisa existe exatamente para
  impedir alguém de "só fazer o botõeszinho" contra o Anexo IX.
