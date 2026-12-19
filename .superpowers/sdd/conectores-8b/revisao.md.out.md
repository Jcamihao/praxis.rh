# Revisão 8b (sonnet, só leitura)

## ALTA
- competencias.service.ts:605 + aviso-previo.repositorio.ts:~103 (filtro `fim >= periodo.de`): banco é acumulado desde a admissão, mas aviso que terminou ANTES do período não é carregado. Aviso de novembro some na consolidação de dezembro: dias de redução voltam a -120 cada, saldo salta. Correção: janela do banco só com `inicio <= ate` (sem `fim >= de`).

## MÉDIA
- consolidacao-ponto.ts:~246-253: dia abonado COM batida ainda soma atraso e diasUteisTrabalhados (diaUtil não considera abono), e extras = trabalhado - jornada cheia (0 em 8h), enquanto banco credita +480. Contrato: abonado não gera atraso; extras e banco divergem. Correção: no dia abonado, sem atraso; definir extras = trabalhado (igual ao banco) e testar.
- aviso-trabalhado.ts:22-26: diasDoIntervalo por chamada (array + throw se >400 dias), chamado por dia e por marcação do banco desde a admissão. Aviso limitado a 90 dias, então sem 500, mas é desperdício. Correção: `dia >= somarDias(fim, -6)` sem array.
- registrarDia (consolidacao-ponto.ts:119): atestado em dia abonado deixa de contar em faltasComAtestado. Coerente (dia abonado não é dia exigido), aceitável; mas FALTA lançada em dia abonado é descartada em silêncio (nem faltasDescartadas). Aceitar e documentar.

## BAIXA
- efeitoDoAviso devolve 120 em folga/feriado; só o chamador filtra (banco.ts:22, consolidacao-ponto.ts:249). Contrato pede 0 em folga. Risco para futuros chamadores. Comentário já avisa.
- Facade: Folha injeta classe concreta AvisoPrevioRepositorio (pessoas). Sem ciclo (pessoas.module.ts:31 diz Folha importa Pessoas, nunca o contrário; ponto lido via PontoModule). Tipo AvisoDoPeriodo estrutural, bom. Aceitável.
- competencias.service.spec.ts: só mock vazio; nenhum teste que o aviso chega a consolidarPonto.

## Item 5 (conflito com feat/folha-destino-horas)
- Ambos mexem em consolidarPonto (assinatura posicional: 6º param aviso vs params do item 1) e lerPeriodo (ordem de leituras).
- Se o item 1 mudar bancoHorasMinutos (destino das horas) ou saldoAnteriorDoPeriodo/saldo por período, tem de passar ajusteDoDia/jornada reduzida também; senão banco diverge de extras.
- Se item 1 computar extras por outra via (destino BANCO vs PAGAR), a jornadaExigida reduzida (linha ~249) tem de ser reutilizada por ambos (extrair função jornadaExigidaDoDia).
- Aviso precisa abranger histórico (ALTA acima) também no saldo anterior.

## Testes
- Fracos: "aviso fora da janela" não cobre aviso ANTES da janela com banco. Sem teste de atraso/atestado em dia abonado. Sem teste direto de deltaDoDia com ajuste (só via consolidação; Math.max(0) do banco com jornada <120 sem teste). e2e: só 1 falta no dia 16 (dentro dos 7 últimos 14-20); não prova dia 13 (não abonado) nem DUAS_HORAS nem banco.
- Mutantes possíveis vivos: remover Math.max no banco; trocar `dia > aviso.fim` por `>=`(provavelmente morto só se testar fim); abonado sem atraso.

Sem problemas em: efeitoDoAviso últimos 7 (slice(-7), fim inclusivo, <7 dias, INDENIZADO/NENHUMA, datas texto sem fuso); callers sem ajuste idênticos (ponto-leitura.ts:103, marcacoes.service.ts:92); consulta única sem N+1 com escritorioId + RLS; um aviso por vínculo (unique), sem status cancelado.

NÃO verificado: rodar testes; RLS real da consulta; conflito real de merge com a branch irmã; regra legal (contador).
