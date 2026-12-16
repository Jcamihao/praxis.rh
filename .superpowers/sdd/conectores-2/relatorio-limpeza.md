# Relatorio limpeza (item 2, conectores-2)

Branch feat/folha-ajuste-tardio, sem commit. Fuso TZ=America/Sao_Paulo. Postgres descartavel 55489, removido, porta sem listener.

## Feito
1. MEDIA atomicidade: e2e com spy em registrarAjusteTardio (PUT e DELETE) -> 5xx, batida inalterada, sem registro e sem auditoria nova. Teste de falha no COMMIT (trigger deferido, so do escritorio do teste, removido no finally): batida e ajuste desfeitos.
2. BAIXA filtro de competencia: ajustesTardiosDoPeriodo filtra competencia < AAAA-MM do periodo. Unit + e2e (ajuste da propria competencia nao conta; o de mes anterior conta).
3. BAIXA bordas: fronteira ganhou 00:00 SP do 1o dia (conta) e 23:59:59 do dia anterior (nao conta). Cobertura do fim do periodo ja existia; esta e a de inicio, nova. Total do teste: 3 -> 4.
4. BAIXA unit: describe 'ajustes tardios do periodo' em competencias.service.spec.ts (vazio, dias distintos, ordem dos avisos, where).

## Verde
- unit competencias.service.spec.ts: 30/30 (TZ SP)
- e2e ponto-tardio: 12/12 (TZ SP, migrate deploy ok, 22 migrations)
- eslint nos 3 arquivos: ok. prettier: ok.
- tsc: erros pre-existentes em outros specs e em competencias.service.spec.ts linhas 191-261 (fora do trecho tocado). Nenhum erro novo nos tocados.
- ponto-rls nao rodado: nao mexi em grants.

## Mutantes (um por vez, restaurado, restoreOk)
- M1 create do AjusteTardio via tenant.run aninhado (fora da tx): MORTO, 9/12 e2e falham. Motivo amplo (transacao aninhada), nao isolado pelo teste de COMMIT.
- M2 sem filtro de competencia: MORTO na unit (1 falha) e e2e (1 falha).
- M3 lt -> lte no fim do periodo: unit SOBREVIVE (unit nao checa criadoEm); e2e MORTO (fronteira).

## Notas para o handoff
- DELETE de marcacao: 204 -> 200 { tardia }. Front ignora corpo.
- AjusteTardio nao guarda usuarioId: autor sai da auditoria por dia+vinculo (aceito, nao alterado).
- backend/node_modules e link para praxis-wt-develop: o prisma generate desta branch gravou o client em praxis-wt-develop/backend/node_modules. Outra worktree agora usa o client desta branch.

## NAO verificado
- ponto-rls e demais e2e (nao tocados).
- Suite e2e completa e outros fusos (TZ=UTC, Tokyo): regra do dono, so arquivos tocados em um fuso.
- Repeticao 15/30 do e2e: nao feita.
