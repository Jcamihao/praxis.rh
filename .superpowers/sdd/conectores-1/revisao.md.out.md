# Revisao item 1 (sonnet, so leitura)

ALTA
- consolidacao-ponto.ts:271,325 + destino-horas.ts:18: saldo do banco (saldoDoVinculo, ponto/regras/banco.ts:22-43) e acumulado desde a admissao E ja inclui as HE do proprio mes (+delta). Compensa contra saldo ja abatido: divida previa -250, HE 150 => saldo -100 => compensa 100, correto 150. Subcompensa (paga a mais). Sinal esta certo (negativo = deve horas, deltaDoDia = trabalhado - jornada); o erro e a base. Correcao: usar saldo anterior ao mes (saldo - delta do mes) ou definir e documentar que saldo-final e a regra aceita; teste consolidacao-ponto.spec:377-380 e e2e (f) consagram o valor errado (-210 vs divida previa -360).
- destino-horas.spec.ts:14-25: gerador LCG estoura 2^53 (semente*1103515245 ~2e18), perde bits baixos. Simulei: usaBanco=true em 1/100 casos; extras=0 em 0/100; teto null/0/valor = 41/28/31. Propriedade quase nao exercita compensacao. Correcao: LCG com Math.imul/ (a*s)%m em BigInt ou mulberry32; assertar contagem minima de cada ramo.

MEDIA
- destino-horas.spec.ts:29-35: caso "sem banco" usa saldo 0 => mutante "ignora usaBanco" sobrevive no unit (so e morto no consolidacao-ponto.spec:371). Correcao: saldo -200 com usaBanco false => compensadas 0.
- destino-horas.ts:16-30: entradas negativas/NaN/teto negativo mantem soma algebrica mas geram faixas negativas/NaN; sem guarda nem teste. Correcao: clamp (extras>=0, teto>=0) ou throw; teste.
- consolidacao-ponto.ts:318-331: relacao horasExcedentesMinutos vs minutosHeAcimaDoTeto so esta no relatorio, nao no codigo. Correcao: comentario curto na funcao e em entrada.ts:CAMPOS_MINUTOS_CALCULADOS.
- mestre-dto.ts:178-181: configurar-app.ts:85 usa transform sem enableImplicitConversion => "false" string e recusada (OK). Mas e2e so cobre null (folha-teto-he (g)); falta teste de string => 400.

BAIXA
- entrada.ts:237-243: valida cada campo em [0, minutosNoMes] mas nao a relacao compensadas+excedentes <= HE; snapshot corrompido passa. Aceitavel (nao editavel).
- consolidacao-ponto.spec.ts:~384-389: teste "nao mudam" assere so <=150, fraco; assertar igualdade com e sem banco de minutosHe50/100.
- Sem teste visivel de consolidarSemPonto => horas*=0 (vem de snapshotZerado, correto por leitura).

Sem problemas em:
- Invariante algebrica (destino-horas.ts:17-29) em extras 0, teto 0, null, saldo 0, saldo > extras, saldo positivo: correta; sem flag compensadas=0; sem arredondamento.
- consolidarPonto: so linhas adicionadas; dividirHorasExtras/excedenteDoTeto/minutosHe50/100 intocados; diff nao toca calculo.service nem motor-*. PONTO desligado = snapshotZerado = 0.
- entrada.ts: campos novos fora de editaveis, ausente=0 (comCamposCalculadosPadrao), snapshotZerado, contagem de chaves atualizada.
- Mestre: PUT sem campo => undefined => Prisma mantem; null => 400 (ValidateIf); coluna default false, migration aditiva com GRANT UPDATE por coluna, lista folha-rls atualizada, RLS intacta; GET devolve campo; select em competencias.service.
- Arquitetura: regra pura em folha/regras, sem I/O, SRP ok.

NAO verificado: auditoria do PUT (nao li trecho abaixo de mestres.service:360), e2e/testes (nao rodados), estado real do banco/RLS.
