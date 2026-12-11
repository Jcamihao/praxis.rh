# Revisão da task 8 da folha: férias, afastamento e DSR sobre HE

Data: 2026-12-09. Branch `feat/folha-ferias`, base `develop` a4750b1. Executor: Claude Haiku 5.5 (dev). Conferência e mutantes registrados pelo agente principal.

## Commits

- `6fa3ad6` feat(ferias): abono de férias e espécie de licença na ausência
- `7d7d03c` feat(folha): regras de férias com abono, afastamento por espécie e DSR sobre HE
- `ac60cff` feat(folha): consolidação lê férias e afastamento da ausência
- `faf4ade` test(folha): limite do abono no snapshot de férias
- docs: CONTRATO-FOLHA (seção 10-B), este relatório e HANDOFF (commits próprios)

## Testes verdes

Unitários (jest --runInBand, um arquivo por vez):
- UTC, America/Sao_Paulo e Asia/Tokyo: 12 arquivos novos e alterados, todos verdes (afastamentos 8, ferias-calc 22, dsr-he 5, motor-ausencias 14, consolidacao-ponto 14, motor-proventos 30, deducoes 25, verbas 17, competencias.service 11, ferias regras 29, ferias dto 13, ferias ausencias.service 14).

Integração (Postgres descartável, migrations aplicadas incluindo `20261213100000`):
- ferias.e2e 35/35 (inclui abono e espécie, novo bloco)
- ferias-rls 10/10 (config serial)
- grants 37/37
- folha-consolidacao 5/5
- folha-mestres 17/17
- folha-modulo 5/5
- pedidos-ausencia 24/24
- ponto 21/21

Build: `nest build` limpo. Lint (eslint) dos arquivos alterados: limpo. Prettier aplicado.

## Mutantes (um por vez, arquivo de teste afetado, restaurado com git checkout)

Total 20. Mortos: 20 após ajuste. Sobreviventes: 0. Equivalentes: nenhum identificado.

| # | Mutante | Resultado |
|---|---|---|
| M1 | fronteira do 15º dia (<= em vez de <) | morto |
| M2 | maternidade classificada como EMPRESA | morto |
| M3 | faixa de direito 6-14 vira 6-15 | morto |
| M4 | limite do abono por 2 em vez de 3 | morto |
| M5 | terço com divisor 30 em vez de 90 | morto |
| M6 | abono sem o terço (x3 em vez de x4) | morto |
| M7 | sem direito não avisa | morto |
| M8 | gozo acima do direito aceito | morto |
| M9 | DSR multiplica pelos dias úteis (inverte) | morto |
| M10 | DSR ignora HE100 | morto |
| M11 | férias paga dia coberto por afastamento | morto |
| M12 | afastamento da empresa com 31 em vez de 30 | morto |
| M13 | salário-base paga dias de afastamento | morto (motor-ausencias); motor-proventos não pega |
| M14 | falta descartada conta como injustificada | morto |
| M15 | abono soma todos os períodos, não só os que começam no mês | morto |
| M16 | DSR fora do motor (lista vazia) | morto |
| M17 | aviso de falta descartada removido | morto |
| M18 | ABONO_FERIAS tributa INSS (remuneratória) | morto |
| M19 | SALARIO_MATERNIDADE sem marca compensável | morto |
| M20 | limite do abono no snapshot aceita 11 | sobreviveu; teste de fronteira novo em motor-ausencias.spec.ts (commit faf4ade) mata |

Obs.: M13 sobrevive em motor-proventos.spec.ts (esperado: o teste de proventos não cobre afastamento). Morto em motor-ausencias.spec.ts.

## NÃO verificado

- Suíte e2e completa não rodada. Só os arquivos listados acima.
- Intermitência: sem repetição 15x ou 30x dos testes.
- Fusos: só unitários. e2e rodou no fuso padrão do ambiente.
- Diff de "transação atômica" e falha no meio de commit da consolidação: não injetada.
- Front não alterado nem testado.
- Regras de férias, afastamento, DSR, INSS/IRRF e tratamento fiscal: sem validação de contador. Ver seção 10-B do CONTRATO-FOLHA.
- `npx tsc -p tsconfig.json` mostra erros pré-existentes em test/ (fluxo-r1, pedidos-ausencia-corrida, pessoas-cadastro). Não relacionados.
- Conferência de `graphify update .`: ver fim do relatório do agente principal.

## Decisões a validar com contador

Ver CONTRATO-FOLHA 10-B, seção "Pendências em aberto".
