import { saldoDoVinculo, type MarcacaoDoDia } from '../../ponto/regras/banco';
import {
  cobertoPorAusencia,
  ehDiaDeTrabalho,
  type Ausencia,
  type ContextoDias,
} from '../../ponto/regras/calendario';
import { diasDoIntervalo } from '../../ponto/regras/dias';
import type { Jornada } from '../../ponto/regras/jornada';
import {
  atrasoMin,
  trabalhadoMin,
  type Batidas,
} from '../../ponto/regras/marcacao';
import {
  registrarPendencias,
  snapshotZerado,
  type CampoPendente,
  type PeriodoCompetencia,
  type SnapshotConsolidacao,
} from './entrada';

export type ParametrosConsolidacao = {
  limiteHeMensalMinutos: number | null;
  noturnoDas: string;
  noturnoAte: string;
};

type Vinculo = {
  id: string;
  dataAdmissao: string;
  dataDesligamento: string | null;
};

type LeituraDoPeriodo = {
  vinculo: Vinculo;
  jornada: Jornada;
  ctx: ContextoDias;
  marcacoes: ReadonlyMap<string, MarcacaoDoDia>;
  ajustesMin: number;
};

const TIPOS_AFASTAMENTO = ['LICENCA', 'ATESTADO'];

const PADRAO: ParametrosConsolidacao = {
  limiteHeMensalMinutos: null,
  noturnoDas: '22:00',
  noturnoAte: '05:00',
};
const MINUTOS_DIA = 1440;

function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

function minutosNoturnos(
  batidas: Batidas,
  inicioNoturno: number,
  fimNoturno: number,
): number {
  if (batidas.saida === null) return 0;
  const faixas =
    inicioNoturno <= fimNoturno
      ? [[inicioNoturno, fimNoturno]]
      : [
          [0, fimNoturno],
          [inicioNoturno, MINUTOS_DIA],
        ];
  const intersecao = (entrada: number, saida: number) =>
    faixas.reduce(
      (total, [inicio, fim]) =>
        total + Math.max(0, Math.min(fim, saida) - Math.max(inicio, entrada)),
      0,
    );
  const total = intersecao(batidas.entrada, batidas.saida);
  if (batidas.saidaIntervalo === null || batidas.retornoIntervalo === null)
    return total;
  return total - intersecao(batidas.saidaIntervalo, batidas.retornoIntervalo);
}

export function consolidarPonto(
  visao: LeituraDoPeriodo,
  periodo: PeriodoCompetencia,
  parametros: ParametrosConsolidacao = PADRAO,
): SnapshotConsolidacao {
  const { vinculo, jornada, ctx, marcacoes } = visao;
  const snapshot = snapshotZerado(vinculo.id);
  const inicioNoturno = minutos(parametros.noturnoDas);
  const fimNoturno = minutos(parametros.noturnoAte);
  const pendencias = new Set<CampoPendente>(['dsrMinutos']);
  let extras = 0;

  for (const dia of diasDoIntervalo(periodo.de, periodo.ate)) {
    const diaUtil = ehDiaDeTrabalho(dia, jornada, ctx);
    if (diaUtil) snapshot.diasUteisMes++;
    if (
      dia < vinculo.dataAdmissao ||
      (vinculo.dataDesligamento !== null && dia > vinculo.dataDesligamento)
    )
      continue;

    if (cobertoPorAusencia(dia, ctx.ausencias, TIPOS_AFASTAMENTO)) {
      pendencias.add('afastamentos');
      if (diaUtil && cobertoPorAusencia(dia, ctx.ausencias, ['ATESTADO']))
        snapshot.faltasComAtestado++;
      continue;
    }
    if (cobertoPorAusencia(dia, ctx.ausencias, ['FERIAS'])) {
      pendencias.add('ferias');
      continue;
    }
    if (cobertoPorAusencia(dia, ctx.ausencias, ['FALTA'])) {
      if (diaUtil) snapshot.faltasInjustificadas++;
      continue;
    }

    const batidas = marcacoes.get(dia);
    if (!batidas) continue;
    const trabalhado = trabalhadoMin(batidas);
    if (trabalhado === null) continue;

    snapshot.horasTrabalhadasMinutos += trabalhado;
    snapshot.minutosNoturnos += minutosNoturnos(
      batidas,
      inicioNoturno,
      fimNoturno,
    );
    extras += Math.max(
      0,
      trabalhado - (diaUtil ? jornada.jornadaDiariaMin : 0),
    );
    if (diaUtil) {
      snapshot.diasUteisTrabalhados++;
      snapshot.atrasosMinutos += atrasoMin(
        batidas.entrada,
        jornada.entradaPrevistaMin,
      );
    }
  }

  snapshot.minutosHe50 = Math.min(
    extras,
    parametros.limiteHeMensalMinutos ?? extras,
  );
  snapshot.minutosHe100 = extras - snapshot.minutosHe50;
  snapshot.bancoHorasMinutos = saldoDoVinculo({
    admissao: vinculo.dataAdmissao,
    desligamento: vinculo.dataDesligamento,
    hoje: periodo.ate,
    jornada,
    ctx,
    marcacoes: marcacoes.values(),
    ajustesMin: visao.ajustesMin,
  });
  return registrarPendencias(snapshot, [...pendencias]);
}

export function consolidarSemPonto(
  vinculo: Vinculo,
  periodo: PeriodoCompetencia,
  ausencias: readonly Ausencia[] = [],
  ajustesMin = 0,
): SnapshotConsolidacao {
  const inicio =
    periodo.de > vinculo.dataAdmissao ? periodo.de : vinculo.dataAdmissao;
  const fim =
    vinculo.dataDesligamento && vinculo.dataDesligamento < periodo.ate
      ? vinculo.dataDesligamento
      : periodo.ate;
  const pendencias = new Set<CampoPendente>();
  for (const dia of diasDoIntervalo(inicio, fim)) {
    if (cobertoPorAusencia(dia, ausencias, TIPOS_AFASTAMENTO)) {
      pendencias.add('afastamentos');
    } else if (cobertoPorAusencia(dia, ausencias, ['FERIAS'])) {
      pendencias.add('ferias');
    }
  }
  return registrarPendencias(
    { ...snapshotZerado(vinculo.id), bancoHorasMinutos: ajustesMin },
    [...pendencias],
  );
}
