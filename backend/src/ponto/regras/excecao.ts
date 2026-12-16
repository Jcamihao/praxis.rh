import { diaDaSemana, diasDoIntervalo } from './dias';
import { type Jornada } from './jornada';
import { type Batidas } from './marcacao';

// Registro por excecao (CLT art. 74 par. 4o): empregador com ate 20 empregados anota so as
// ocorrencias (faltas, ferias, licencas, afastamentos) e o dia util sem ocorrencia vale como
// trabalho presumido. Acima de 20 nao substitui a marcacao (par. 2o). Caminho C da pesquisa
// docs/pesquisas/2026-12-16-portaria-671-2021-ponto-colaborador.md. Nao e REP: nenhum peso de
// INPI/ICP-Brasil/livro-razao; so a presuncao de jornada em empresa pequena, com declaracao.

// CLT art. 74 par. 4o: o limiar de 20 veio da Lei 14.420/2022 (antes era 10, Lei 13.467/2017).
export const LIMITE_EMPREGADOS_EXCECAO = 20;

export function dentroDoLimiteDeExcecao(vinculosAtivos: number): boolean {
  return vinculosAtivos <= LIMITE_EMPREGADOS_EXCECAO;
}

// Rotulos de um dia sob o regime de excecao (a resposta da API; nao persistem em nada).
export const DIA_EXCECAO = {
  FERIADO: 'FERIADO', // nao util do escritorio (vale mesmo num dia de jornada)
  DESCANSO: 'DESCANSO', // fora da jornada (fim de semana)
  AFASTAMENTO: 'AFASTAMENTO', // cobertura por afastamento (prioridade sobre ausencia)
  MARCADO: 'MARCADO', // teve marcacao com saida (dia completo importado/manual)
  MARCADO_INCOMPLETO: 'MARCADO_INCOMPLETO', // entrada sem saida (pendencia real, nao presumida)
  PRESUMIDO: 'PRESUMIDO', // dia util sem ocorrencia com o regime vigente (trabalho presumido)
  SEM_REGISTRO: 'SEM_REGISTRO', // dia util sem ocorrencia sem o regime (vira pendencia normal)
} as const;

// Ocorrencia que cobre o dia. tipo e o tipo da Ausencia (FERIAS/LICENCA/ATESTADO/FALTA/OUTRO) ou
// 'AFASTAMENTO' (vindo do DP). fim null = em aberto (coberto do inicio em diante).
export type Ocorrencia = {
  id?: string;
  tipo: string;
  inicio: string;
  fim: string | null;
};

export type DiaExcecao = {
  dia: string;
  tipo: string;
  motivoId?: string;
};

export type ParametrosDiasExcecao = {
  de: string;
  ate: string;
  admissao: string;
  desligamento: string | null;
  jornada: Jornada;
  diasNaoUteis: ReadonlySet<string>;
  // Ocorrencias do vinculo ja lidas (ausencias + afastamentos); sem sobreposicao de ausencia garantida.
  ocorrencias: readonly Ocorrencia[];
  marcacoes: ReadonlyMap<string, Batidas>;
  // Verdadeiro so quando a config da empresa esta vigente (<= 20). Falso => PRESUMIDO vira SEM_REGISTRO.
  presume: boolean;
};

function cobre(o: Ocorrencia, dia: string): boolean {
  if (o.inicio > dia) return false;
  return o.fim === null || dia <= o.fim;
}

function naJornada(dia: string, jornada: Jornada): boolean {
  return (jornada.diasUteis & (1 << diaDaSemana(dia))) !== 0;
}

function primeiroCoberto(
  ocs: readonly Ocorrencia[],
  dia: string,
): Ocorrencia | undefined {
  return ocs.find((o) => cobre(o, dia));
}

function rotuloDe(o: Ocorrencia): string {
  return o.tipo === DIA_EXCECAO.AFASTAMENTO
    ? DIA_EXCECAO.AFASTAMENTO
    : o.tipo;
}

// Classifica um dia (null fora do vinculo). Ordem: vinculo > feriado > descanso > afastamento >
// ausencia > marcacao > presumido/sem registro. Feriado e descanso nao sao pendencia nem presuncao.
export function diaExcecao(
  p: ParametrosDiasExcecao,
  dia: string,
): DiaExcecao | null {
  if (dia < p.admissao) return null;
  if (p.desligamento !== null && dia > p.desligamento) return null;

  if (p.diasNaoUteis.has(dia)) return { dia, tipo: DIA_EXCECAO.FERIADO };
  if (!naJornada(dia, p.jornada)) return { dia, tipo: DIA_EXCECAO.DESCANSO };

  const afast = primeiroCoberto(
    p.ocorrencias.filter((o) => o.tipo === DIA_EXCECAO.AFASTAMENTO),
    dia,
  );
  if (afast) {
    return { dia, tipo: DIA_EXCECAO.AFASTAMENTO, motivoId: afast.id };
  }
  const aus = primeiroCoberto(
    p.ocorrencias.filter((o) => o.tipo !== DIA_EXCECAO.AFASTAMENTO),
    dia,
  );
  if (aus) return { dia, tipo: rotuloDe(aus), motivoId: aus.id };

  const m = p.marcacoes.get(dia);
  if (m !== undefined) {
    return {
      dia,
      tipo:
        m.saida === null
          ? DIA_EXCECAO.MARCADO_INCOMPLETO
          : DIA_EXCECAO.MARCADO,
    };
  }
  return {
    dia,
    tipo: p.presume ? DIA_EXCECAO.PRESUMIDO : DIA_EXCECAO.SEM_REGISTRO,
  };
}

export function diasDeExcecao(p: ParametrosDiasExcecao): DiaExcecao[] {
  const inicio = p.de > p.admissao ? p.de : p.admissao;
  const fim =
    p.desligamento !== null && p.desligamento < p.ate ? p.desligamento : p.ate;
  if (inicio > fim) return [];
  const saida: DiaExcecao[] = [];
  for (const dia of diasDoIntervalo(inicio, fim)) {
    const d = diaExcecao(p, dia);
    if (d) saida.push(d);
  }
  return saida;
}
