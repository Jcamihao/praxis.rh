# Revisão da task 6 de Folha

Data 2026-12-07. Codex GPT-6.2 Sol, esforço medium, substituiu o Haiku indisponível na implementação. Outro agente Codex GPT-6.2 Sol, esforço medium, fez a revisão independente no lugar do Sonnet indisponível. Branch `feat/folha-proventos` a partir de `develop` em `075a8d7`.

## Revisão independente

- O motor confirma dias úteis do mês pelo calendário e recorta as datas ao vínculo. Cada dia útil aplicável precisa ter exatamente uma vigência de salário. As contagens declaradas são conferidas por vigência. Lacunas, sobreposições e calendários duplicados bloqueiam o cálculo.
- Noturno agregado exige cobertura salarial uniforme inclusive nos dias civis fora da escala. Se a convenção aumenta a taxa em parte do intervalo, bloqueia até haver rateio. O aviso de piso cruza os dias úteis em que as três vigências coexistem. A validação de convenção também rejeita chaves herdadas do protótipo.
- O cálculo completo bloqueia HE50 e HE100 antes de monetizar por DSR pendente. As funções também rejeitam totais de minutos fisicamente incompatíveis, salários inseguros e parâmetros de HE isolada inválidos. A combinação de insalubridade e periculosidade segue bloqueada.
- Motor 31/31 em UTC, America/Sao_Paulo e Asia/Tokyo. Catálogo 16/16 e convenção 12/12. Build, lint sem avisos e `git diff --check` passaram.

## Mutantes da revisão

| Defeito injetado | Resultado |
|---|---|
| Omitir dia útil sem cobertura salarial | Morto pela validação da cobertura do vínculo |
| Permitir duas vigências para o mesmo dia | Morto pelo caso de sobreposição com somatório mensal correto |
| Aceitar contagens salariais redistribuídas | Morto pela verificação de cada vigência |
| Aplicar aumento de convenção parcial ao mês | Morto pelo cenário noturno sem rateio |
| Aceitar datas duplicadas no calendário | Morto pela verificação das datas úteis |
| Liberar HE100 com DSR pendente | Morto pelo cenário de bloqueio antes da monetização |
| Aceitar nome herdado como parâmetro de convenção | Morto pelo teste da lista fechada de parâmetros |

Sete mortos, zero sobreviventes e zero equivalentes. Os arquivos foram restaurados após cada mutação.

## Verificações

- Primeiro golden test falhou antes da implementação por ausência do módulo. Prisma Client gerado. Build do backend e lint dos arquivos da task.
- Motor 22/22 em cada fuso UTC, America/Sao_Paulo e Asia/Tokyo. Catálogo 16/16.
- Valores de referência cobrem salário proporcional por vigência, HE50, HE100, adicional noturno, insalubridade e periculosidade. Frações inteiras preservam meio centavo. O motor testa o limite de inteiros seguros.
- Casos de bloqueio cobrem pendências do snapshot, DSR ainda sem fórmula, adicionais simultâneos, dias úteis indisponíveis e horas agregadas sem rateio por vigência. Piso da convenção gera aviso.

## Mutantes

| Defeito injetado | Resultado |
|---|---|
| Dividir o salário pela soma dos dias de vigência | Morto pelo cenário de vigência parcial |
| Usar 60 minutos na hora noturna | Morto pelo cenário da hora de 53 minutos |
| Ignorar a fórmula pendente de DSR | Morto pelo bloqueio de cálculo com HE |
| Permitir insalubridade e periculosidade simultâneas | Morto pelo cenário de adicionais |
| Ignorar adicional mais favorável da convenção na HE50 | Morto pelo cenário de confronto com a convenção |
| Truncar frações de centavo | Morto por quatro goldens, incluindo o meio centavo |
| Presumir incidência nula para estorno | Morto pelo bloqueio do catálogo |

Sete mortos, zero sobreviventes e zero equivalentes. Cada arquivo foi restaurado após a mutação.

## NÃO verificado

- E2E, conexão e transação de banco. Esta etapa implementa funções puras. A task 10 integra o calendário, as fontes e a gravação.
- A task 10 ainda precisa alimentar o calendário de dias úteis com a escala e feriados, os limites do vínculo e as vigências salariais. O motor verifica coerência e cobertura dos dados fornecidos. A composição com as deduções da task 7 ainda está pendente.
- Fórmula de DSR e combinação de adicionais. O dono adiou as regras. O motor bloqueia até definição.
- Catálogo para abono de férias, afastamento a cargo da empresa, indenizado genérico e estorno. As próximas tasks devem definir espécie/incidência antes de usar os códigos.
- Grafo AST. O agente principal atualiza após a revisão.

- Conferência independente do principal (Codex), 2026-12-07: motor 31/31; graphify AST atualizado na worktree, com SQL não extraído por falta do parser.
