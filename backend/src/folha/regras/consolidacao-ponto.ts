import { saldoDoVinculo, type MarcacaoDoDia } from '../../ponto/regras/banco';
import {
  cobertoPorAusencia,
  ehDiaDeTrabalho,
  type Ausencia,
  type ContextoDias,
} from '../../ponto/regras/calendario';
import { somarDias } from '../../comum/datas';
import { diaDaSemana, diasDoIntervalo } from '../../ponto/regras/dias';
import type { Jornada } from '../../ponto/regras/jornada';
import {
  atrasoMin,
  trabalhadoMin,
  type Batidas,
} from '../../ponto/regras/marcacao';
import {
  CATEGORIAS_PAGAMENTO,
  registrarPendencias,
  snapshotZerado,
  type AfastamentoSnapshot,
  type CampoPendente,
  type CategoriaPagamento,
  type PeriodoCompetencia,
  type SnapshotConsolidacao,
} from './entrada';
import {
  confrontar,
  coberturaDaConvencao,
  type ConvencaoSnapshot,
} from './convencao';
import { ordenarAfastamentos, prorrogacaoSuspeita } from './afastamentos';
import {
  efeitoDoAviso,
  type AvisoDoPeriodo,
  type EfeitoDoAviso,
} from './aviso-trabalhado';
import { destinoDasHoras } from './destino-horas';

export type ParametrosConsolidacao = {
  limiteHeMensalMinutos: number | null;
  tetoHeMensalMinutos: number | null;
  usaBancoDeHoras: boolean;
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

type Alvo = { snapshot: SnapshotConsolidacao; pendencias: Set<CampoPendente> };

export const HORA_NOTURNA_PADRAO = 53;

export const PADRAO: ParametrosConsolidacao = {
  limiteHeMensalMinutos: null,
  tetoHeMensalMinutos: null,
  usaBancoDeHoras: false,
  noturnoDas: '22:00',
  noturnoAte: '05:00',
};
const MINUTOS_DIA = 1440;
const TIPOS_QUE_ABSORVEM_O_DIA = ['LICENCA', 'ATESTADO', 'FERIAS'];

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

// Afastamento com fonte na folha: licenca com categoria de pagamento. Atestado e licenca sem categoria seguem pendentes.
const ehCategoria = (valor: unknown): valor is CategoriaPagamento =>
  CATEGORIAS_PAGAMENTO.includes(valor as CategoriaPagamento);
type AfastamentoComFonte = Ausencia & { categoria: CategoriaPagamento };
const temFonteNaFolha = (a: Ausencia): a is AfastamentoComFonte =>
  a.tipo === 'LICENCA' && ehCategoria(a.categoria);
const semFonteNaFolha = (a: Ausencia) =>
  a.tipo === 'ATESTADO' || (a.tipo === 'LICENCA' && !temFonteNaFolha(a));
const comoAfastamento = (a: AfastamentoComFonte): AfastamentoSnapshot => ({
  categoria: a.categoria,
  inicio: a.inicio,
  fim: a.fim,
});

// Um dia coberto por ausencia: falta, ferias ou afastamento. Precedencia: afastamento > ferias > falta.
function registrarDia(
  dia: string,
  diaUtil: boolean,
  ausencias: readonly Ausencia[],
  alvo: Alvo,
): boolean {
  const { snapshot, pendencias } = alvo;
  if (cobertoPorAusencia(dia, ausencias, ['ATESTADO']) && diaUtil) {
    snapshot.faltasComAtestado++;
  }
  if (ausencias.some((a) => semFonteNaFolha(a) && cobre(a, dia))) {
    pendencias.add('afastamentos');
  }
  const absorvido = cobertoPorAusencia(
    dia,
    ausencias,
    TIPOS_QUE_ABSORVEM_O_DIA,
  );
  if (cobertoPorAusencia(dia, ausencias, ['FALTA'])) {
    if (!diaUtil) return true;
    if (absorvido) snapshot.faltasDescartadas++;
    else snapshot.faltasInjustificadas++;
    return true;
  }
  return absorvido;
}

const cobre = (a: Ausencia, dia: string) => a.inicio <= dia && dia <= a.fim;
const cruza = (
  a: { inicio: string; fim: string },
  periodo: PeriodoCompetencia,
) => a.inicio <= periodo.ate && a.fim >= periodo.de;

// Faltas do aquisitivo null = ferias antes de 12 meses de vinculo: sem base, pendencia.
// anteriores: afastamentos por doenca que terminaram antes do periodo (base da prorrogacao).
function preencherFontes(
  alvo: Alvo,
  ausencias: readonly Ausencia[],
  anteriores: readonly AfastamentoSnapshot[],
  periodo: PeriodoCompetencia,
  faltasAquisitivo: number | null,
): void {
  const comFonte = ausencias.filter(temFonteNaFolha).map(comoAfastamento);
  alvo.snapshot.afastamentos = ordenarAfastamentos(
    ausencias
      .filter(temFonteNaFolha)
      .filter((a) => cruza(a, periodo))
      .map(comoAfastamento),
  );
  if (prorrogacaoSuspeita([...anteriores, ...comFonte], periodo)) {
    alvo.pendencias.add('afastamentos');
  }
  const feriasDoMes = ausencias.filter(
    (a) => a.tipo === 'FERIAS' && cruza(a, periodo),
  );
  if (feriasDoMes.length === 0) {
    alvo.snapshot.ferias = null;
    return;
  }
  const iniciadas = feriasDoMes.filter((a) => a.inicio >= periodo.de);
  const semAbono = iniciadas.some(
    (a) => a.abonoDias === undefined || a.abonoDias === null,
  );
  if (semAbono || faltasAquisitivo === null) alvo.pendencias.add('ferias');
  alvo.snapshot.ferias = {
    abonoDias: iniciadas.reduce((soma, a) => soma + (a.abonoDias ?? 0), 0),
    ausenciasPeriodoAquisitivo: faltasAquisitivo ?? 0,
    periodos: feriasDoMes.map(({ inicio, fim }) => ({ inicio, fim })),
  };
}

// Dias de repouso do mes para o DSR: domingos e feriados/pontes cadastrados no escritorio.
function diasDeRepouso(periodo: PeriodoCompetencia, ctx: ContextoDias): number {
  return diasDoIntervalo(periodo.de, periodo.ate).filter(
    (dia) => diaDaSemana(dia) === 0 || ctx.diasNaoUteis.has(dia),
  ).length;
}

const TIPOS_QUE_COBREM_A_FALTA = ['FERIAS', 'LICENCA', 'ATESTADO'];

// Faltas injustificadas no periodo aquisitivo: so dia de trabalho da escala, sem ferias, afastamento ou atestado.
// Conta dentro do periodo dado (nunca a ausencia inteira).
export function contarFaltasNoPeriodo(
  ausencias: readonly Ausencia[],
  periodo: PeriodoCompetencia,
  diaDeTrabalho: (dia: string) => boolean,
): number {
  const faltas = ausencias.filter((a) => a.tipo === 'FALTA');
  const cobertura = ausencias.filter((a) =>
    TIPOS_QUE_COBREM_A_FALTA.includes(a.tipo),
  );
  return diasDoIntervalo(periodo.de, periodo.ate).filter(
    (dia) =>
      diaDeTrabalho(dia) &&
      cobertoPorAusencia(dia, faltas) &&
      !cobertoPorAusencia(dia, cobertura),
  ).length;
}

// Jornada exigida no dia: 0 em folga, feriado ou dia abonado; senao a jornada menos a reducao do aviso.
function jornadaExigidaNoDia(
  diaUtil: boolean,
  jornadaMin: number,
  efeito: EfeitoDoAviso | null,
): number {
  if (!diaUtil || efeito?.diaAbonado) return 0;
  return Math.max(0, jornadaMin - (efeito?.reducaoJornadaMin ?? 0));
}

export function consolidarPonto(
  visao: LeituraDoPeriodo,
  periodo: PeriodoCompetencia,
  parametros: ParametrosConsolidacao = PADRAO,
  faltasAquisitivo: number | null = 0,
  anteriores: readonly AfastamentoSnapshot[] = [],
  saldoAnteriorMin = 0,
  aviso: AvisoDoPeriodo | null = null,
): SnapshotConsolidacao {
  const { vinculo, jornada, ctx, marcacoes } = visao;
  const snapshot = snapshotZerado(vinculo.id);
  const alvo: Alvo = { snapshot, pendencias: new Set() };
  const inicioNoturno = minutos(parametros.noturnoDas);
  const fimNoturno = minutos(parametros.noturnoAte);
  let extras = 0;

  for (const dia of diasDoIntervalo(periodo.de, periodo.ate)) {
    const diaUtil = ehDiaDeTrabalho(dia, jornada, ctx);
    if (diaUtil) snapshot.diasUteisMes++;
    if (
      dia < vinculo.dataAdmissao ||
      (vinculo.dataDesligamento !== null && dia > vinculo.dataDesligamento)
    )
      continue;
    const efeito = aviso ? efeitoDoAviso(aviso, dia) : null;
    const abonado = efeito?.diaAbonado === true;
    if (registrarDia(dia, diaUtil && !abonado, ctx.ausencias, alvo)) continue;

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
    const jornadaExigida = jornadaExigidaNoDia(
      diaUtil,
      jornada.jornadaDiariaMin,
      efeito,
    );
    const extrasDoDia = Math.max(0, trabalhado - jornadaExigida);
    extras += extrasDoDia;
    if (extrasDoDia > 0) snapshot.diasComHe.push(dia);
    if (diaUtil) {
      snapshot.diasUteisTrabalhados++;
      if (!abonado) {
        snapshot.atrasosMinutos += atrasoMin(
          batidas.entrada,
          jornada.entradaPrevistaMin,
        );
      }
    }
  }

  Object.assign(
    snapshot,
    dividirHorasExtras(extras, parametros.limiteHeMensalMinutos),
  );
  // Excedente do teto ignora o banco. Sem banco, horasExcedentesMinutos (destino) e igual a ele.
  snapshot.minutosHeAcimaDoTeto = excedenteDoTeto(
    extras,
    parametros.tetoHeMensalMinutos,
  );
  snapshot.diasRepousoMes = diasDeRepouso(periodo, ctx);
  preencherFontes(alvo, ctx.ausencias, anteriores, periodo, faltasAquisitivo);
  snapshot.bancoHorasMinutos = saldoDoVinculo({
    admissao: vinculo.dataAdmissao,
    desligamento: vinculo.dataDesligamento,
    hoje: periodo.ate,
    jornada,
    ctx,
    marcacoes: marcacoes.values(),
    ajustesMin: visao.ajustesMin,
    ajusteDoDia: aviso ? (dia) => efeitoDoAviso(aviso, dia) : undefined,
  });
  aplicarDestinoDasHoras(snapshot, extras, saldoAnteriorMin, parametros);
  return registrarPendencias(snapshot, [...alvo.pendencias]);
}

export function consolidarSemPonto(
  vinculo: Vinculo,
  periodo: PeriodoCompetencia,
  ausencias: readonly Ausencia[] = [],
  ajustesMin = 0,
  faltasAquisitivo: number | null = 0,
  anteriores: readonly AfastamentoSnapshot[] = [],
): SnapshotConsolidacao {
  const inicio =
    periodo.de > vinculo.dataAdmissao ? periodo.de : vinculo.dataAdmissao;
  const fim =
    vinculo.dataDesligamento && vinculo.dataDesligamento < periodo.ate
      ? vinculo.dataDesligamento
      : periodo.ate;
  const alvo: Alvo = {
    snapshot: { ...snapshotZerado(vinculo.id), bancoHorasMinutos: ajustesMin },
    pendencias: new Set(),
  };
  for (const dia of diasDoIntervalo(inicio, fim)) {
    registrarDia(dia, false, ausencias, alvo);
  }
  preencherFontes(alvo, ausencias, anteriores, periodo, faltasAquisitivo);
  return registrarPendencias(alvo.snapshot, [...alvo.pendencias]);
}

// Teto mensal de HE: so conta o que passa do teto. Nao altera o total pago (50% e 100%).
export function excedenteDoTeto(
  totalExtrasMin: number,
  teto: number | null,
): number {
  if (teto === null) return 0;
  return Math.max(0, totalExtrasMin - teto);
}

// Saldo anterior ao mes (negativo = horas devidas). O saldo final ja inclui as HE do mes: nao serve para compensar.
export function saldoAnteriorDoPeriodo(
  visao: LeituraDoPeriodo,
  periodo: PeriodoCompetencia,
  aviso: AvisoDoPeriodo | null = null,
): number {
  const { vinculo, jornada, ctx, marcacoes } = visao;
  return saldoDoVinculo({
    admissao: vinculo.dataAdmissao,
    desligamento: vinculo.dataDesligamento,
    hoje: somarDias(periodo.de, -1),
    jornada,
    ctx,
    marcacoes: marcacoes.values(),
    ajustesMin: visao.ajustesMin,
    ajusteDoDia: aviso ? (dia) => efeitoDoAviso(aviso, dia) : undefined,
  });
}

function aplicarDestinoDasHoras(
  snapshot: SnapshotConsolidacao,
  extrasMin: number,
  saldoAnteriorMin: number,
  parametros: ParametrosConsolidacao,
): void {
  const destino = destinoDasHoras({
    extrasMin,
    saldoBancoMin: saldoAnteriorMin,
    tetoMin: parametros.tetoHeMensalMinutos,
    usaBanco: parametros.usaBancoDeHoras,
  });
  snapshot.horasCompensadasMinutos = destino.compensadasMin;
  snapshot.horasExcedentesMinutos = destino.excedentesMin;
}

function dividirHorasExtras(total: number, limite: number | null) {
  const minutosHe50 = Math.min(total, limite ?? total);
  return { minutosHe50, minutosHe100: total - minutosHe50 };
}

export function classificarHorasComConvencao(
  total: number,
  mestreLimite: number | null,
  periodo: PeriodoCompetencia,
  convencao: ConvencaoSnapshot | null,
): { minutosHe50: number; minutosHe100: number } {
  const convencional = convencao?.parametros.limiteHeMensalMinutos;
  const cobertura = coberturaDaConvencao(convencao, periodo);
  const habitual = dividirHorasExtras(total, mestreLimite);
  if (cobertura === 'AUSENTE' || convencional === undefined) return habitual;

  const limite =
    mestreLimite === null
      ? convencional
      : confrontar(mestreLimite, convencional);
  const ajustado = dividirHorasExtras(total, limite);
  if (
    cobertura === 'PARCIAL' &&
    habitual.minutosHe50 !== ajustado.minutosHe50
  ) {
    throw new Error(
      'limite de horas extras sem rateio por vigencia da convencao',
    );
  }
  return ajustado;
}
