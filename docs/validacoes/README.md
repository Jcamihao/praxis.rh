# Validações do advogado e do contador

Data de referência: 2026-12-19. Estado: **perguntas abertas**. Nenhuma regra foi confirmada ainda.

Este diretório serve para trocar o selo "Regra em validação" por regra confirmada por profissional. Quem usa: o dono, que leva as perguntas ao advogado trabalhista e ao contador.

Regra de ouro: o sistema não afirma norma. Cada documento mostra o **comportamento atual** do código (arquivo:linha) e faz **perguntas objetivas** (sim/não, com justificativa pedida). Quem responde é o profissional. Texto de lei citado no código é apenas o que o código diz; fica marcado "NAO verificado" até o profissional confirmar.

## Arquivos

| Arquivo | Para quem | Perguntas |
|---|---|---|
| advogado-trabalhista.md | Advogado trabalhista (e privacidade, quando citado) | 13 (a a m) |
| contador.md | Contador | 11 (a a k) |
| lista-de-selos.md | Interno (dev e dono) | inventário dos selos e comentários "a validar" ligados às perguntas |

Os textos de LGPD não são repetidos aqui: estão em docs/legal/README.md (12 perguntas ao advogado). Referencie-os.

## Ordem de envio

1. **Advogado, primeiro:** (a), (b) e (d) destravam o dossiê de desligamento, os descontos em folha e o registro de ponto por exceção. São os que mais bloqueiam o produto.
2. **Contador, em paralelo:** (a), (b) e (h) destravam o calendário de obrigações e as tabelas de INSS/IRRF/FGTS. (i) destrava a conferência de 13º e rescisão.
3. **Depois:** o restante, conforme a lista-de-selos.

Recomendação: mandar os dois documentos juntos, com prazo de resposta combinado com cada profissional. Motivo: as perguntas do contador sobre tabelas e 5º dia útil afetam a folha e o calendário já em uso.

## Modelo de registro de resposta

Copie este bloco para a pergunta respondida (no próprio arquivo, abaixo dela, ou em um registro do dono):

```
Pergunta: (letra) - titulo curto
Data da resposta: AAAA-MM-DD
Profissional: nome completo
Registro profissional: OAB nº / CRC nº (o dono preenche; não inventar)
Resposta: sim | não | ajuste (descrever)
Justificativa / fundamento citado pelo profissional: texto dele, com o artigo ou a norma que ele citou
Ação no produto: o que muda no código ou no texto (arquivo:linha), ou "nenhuma"
Status: aberto | respondido | aplicado
Verificado por: quem conferiu que a ação foi aplicada (data)
```

Status:
- **aberto**: pergunta enviada, sem resposta.
- **respondido**: profissional respondeu; produto ainda não mudou.
- **aplicado**: código ou texto ajustado e conferido. Só então o selo sai.

## Quando o selo sai

O selo "Regra em validação" sai de um lugar quando a pergunta ligada a ele está **aplicada**. Veja lista-de-selos.md. Se a resposta divergir do código, o código muda antes, com teste.

## Divergências encontradas entre planos e código (2026-12-19)

Leitura do código feita para estes documentos. Cada item abaixo tem a pergunta que o cobre.

| Plano diz | Código faz | Pergunta |
|---|---|---|
| DSR sobre HE "pendente no contrato" | Implementado: backend/src/folha/regras/dsr-he.ts:4-27; docs/CONTRATO-FOLHA.md:135 diz "implementado" | contador (e) |
| Exportação para Onvio e Domínio | Não há formato Onvio/Domínio no código. Existe JSON versão 1 e CSV canônico: backend/src/folha/regras/exportacao-canonica.ts:4, 6-14 | contador (f) |
| Chave PIX em dados bancários | Não há campo de PIX em backend/src nem em backend/prisma/schema.prisma. Só menção em frontend/src/app/funcionalidades/inicio/dominio/linha-do-tempo.ts | advogado (f) |
| Tabela de FGTS vigente | Não há tipo FGTS em TabelaLegal (migration 20261211010000, linhas 91-94: só INSS, IRRF_MENSAL, MINIMO, SALARIO_FAMILIA) | contador (h) |
| Tabelas legais com vigência 2026 | Todas com "ate" 2026-12-31 (migration 20261211010000, linhas 91-94). Sem linha de 2027, o cálculo não tem tabela | contador (h) |
| Saldo do Ponto reflete aviso prévio | A folha aplica a redução (backend/src/folha/regras/consolidacao-ponto.ts:219-226). No Ponto, o saldo aceita ajuste por parâmetro (backend/src/ponto/regras/banco.ts:10, 40, 56), mas nenhum código em backend/src/ponto o alimenta com o aviso | advogado (e) |
| Ex-colaborador: leitura do histórico por 90 dias | Não encontrado no código. Há limite de 500 eventos no histórico (backend/src/pessoas/vinculos-leitura.service.ts:38-39), sem prazo de 90 dias | advogado (g) |
| Compensação do banco de horas, fronteira de 6 meses | Não encontrado. Há saldo e ajustes (backend/src/ponto/banco-horas.service.ts:28-30) e a flag usaBancoDeHoras (backend/src/folha/competencias.service.ts:717, 733) sem a regra de compensação visível | contador (d) |
| Desconto de uniforme e plano de saúde | Não existe no código (busca em backend/src e frontend/src: nenhum resultado). Está só no plano | advogado (b) |

## Decisões do dono (pendentes)

- DECISAO PENDENTE DO DONO: quem é o advogado trabalhista e quem é o contador que validam (plano, Frente 5, "Decisão do dono"). Opção recomendada: os mesmos profissionais que já revisam docs/legal, para uma única rodada.
- DECISAO PENDENTE DO DONO: a chave PIX entra no produto como informação, ou sai do plano? Opção recomendada: sair do plano até a resposta da pergunta (f) do advogado.
- DECISAO PENDENTE DO DONO: desconto de uniforme e plano de saúde ficam no escopo desta versão? Opção recomendada: fora, até a resposta da pergunta (b) do advogado.
- DECISAO PENDENTE DO DONO: a exportação para a contabilidade é Onvio, Domínio ou outro layout? Opção recomendada: perguntar ao escritório contábil antes de escolher (pergunta (f) do contador).

## NAO verificado

- Nenhuma norma foi confirmada por advogado ou contador. Os números citados no código (CLT, Portarias, Leis) são o que o código diz, não o que a equipe verificou.
- Registro profissional, nome de quem valida e datas de resposta: não existem ainda. O dono preenche.
- Se o sistema se comporta como descrito em produção (não foi testado em ambiente real).
