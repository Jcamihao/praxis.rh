import {
  confrontar,
  coberturaDaConvencao,
  type ParametrosConvencao,
  validarParametros,
  type ConvencaoSnapshot,
} from './convencao';
import {
  snapshotPronto,
  snapshotValido,
  type Competencia,
  type PeriodoCompetencia,
  type SnapshotConsolidacao,
  type SnapshotConsolidado,
} from './entrada';
import { calcularHorasExtras } from './horas-extras';
import { calcularDsrHorasExtras } from './dsr-he';
import {
  diasCorridosCobertos,
  salarioBaseCorrido,
  verbasDeAusencias,
} from './proventos-ausencias';
import { diasDoIntervalo } from '../../ponto/regras/dias';
import type { TabelasResolvidas } from './tabelas';
import { arredondarFracao, inteiroNaFaixa, type Centavos } from './valores';
import type { VerbaCalculada } from './verbas';
import type { DescontoAprovado } from './descontos';
import {
  contemDia,
  periodoDaCompetencia,
  periodoValido,
  prepararCalendario,
  remuneracaoEm,
  salarioDasHoras,
  salarioProporcional,
  type CalendarioDaLinha,
  type VigenciaSalarial,
} from './vigencias-salariais';

export type { VerbaCalculada } from './verbas';

export type MestreParametros = {
  minutosMensais: number;
  adicionalHe50Bps: number;
  adicionalHe100Bps: number;
  adicionalNoturnoBps: number;
  horaNoturnaMinutos: number;
  insalubridadeBps: number | null;
  periculosidadeBps: number | null;
};

export type Pencao =
  | { tipo: 'PERCENTUAL'; percentualBps: number }
  | { tipo: 'FIXO'; valorCentavos: Centavos };

export type MestreDeducoes = {
  pencao: Pencao | null;
  vtValorCentavos: Centavos | null;
  beneficioValorCentavos: Centavos | null;
};

export type EntradaLinha = {
  competencia: Competencia;
  consolidado: SnapshotConsolidado;
  calendario: CalendarioDaLinha;
  salarioVigente: VigenciaSalarial[];
  mestre: MestreParametros & MestreDeducoes;
  tabelas: TabelasResolvidas;
  convenio: ConvencaoSnapshot | null;
  adiantamentosCentavos: Centavos;
  descontosAprovados?: DescontoAprovado[];
  dependentes: { tipo: 'IRRF' | 'SALARIO_FAMILIA' }[];
};

export type LinhaCalculada = {
  verbas: VerbaCalculada[];
  baseInss: Centavos;
  baseIrrf: Centavos;
  baseFgts: Centavos;
  proventos: Centavos;
  deducoes: Centavos;
  liquido: Centavos;
  avisos: string[];
};

export type EntradaProventos = Pick<
  EntradaLinha,
  'competencia' | 'calendario' | 'salarioVigente' | 'convenio'
> & {
  consolidado: SnapshotConsolidado | SnapshotConsolidacao;
  mestre: MestreParametros;
  tabelas: Pick<TabelasResolvidas, 'salarioMinimo'>;
};

export function exigirSnapshotPronto(
  consolidado: EntradaProventos['consolidado'],
  periodo: PeriodoCompetencia,
): SnapshotConsolidado {
  const snapshot =
    'pendencias' in consolidado
      ? consolidado
      : { ...consolidado, pendencias: [] };
  if (!Array.isArray(snapshot.pendencias)) {
    throw new Error('snapshot de folha invalido');
  }
  if (!snapshotPronto(snapshot)) {
    throw new Error('snapshot de folha com pendencias');
  }
  if (
    typeof snapshot.vinculoId !== 'string' ||
    !snapshotValido(snapshot, snapshot.vinculoId, periodo)
  ) {
    throw new Error('snapshot de folha invalido');
  }
  return snapshot;
}

function validarMestre(mestre: MestreParametros): void {
  const adicionais = [
    mestre.adicionalHe50Bps,
    mestre.adicionalHe100Bps,
    mestre.adicionalNoturnoBps,
  ];
  const insalubridade = mestre.insalubridadeBps ?? 0;
  const periculosidade = mestre.periculosidadeBps ?? 0;
  if (
    !inteiroNaFaixa(mestre.minutosMensais, 60, 20_000) ||
    !inteiroNaFaixa(mestre.horaNoturnaMinutos, 20, 60) ||
    adicionais.some((bps) => !inteiroNaFaixa(bps, 0, 20_000)) ||
    !inteiroNaFaixa(insalubridade, 0, 10_000) ||
    !inteiroNaFaixa(periculosidade, 0, 10_000)
  ) {
    throw new Error('parametros do mestre invalidos');
  }
  if (insalubridade > 0 && periculosidade > 0) {
    throw new Error('regra de adicionais simultaneos pendente');
  }
}

function convencaoValidada(
  convencao: ConvencaoSnapshot | null,
): ConvencaoSnapshot | null {
  if (!convencao) return null;
  if (!periodoValido(convencao.de, convencao.ate)) {
    throw new Error('periodo da convencao invalido');
  }
  return { ...convencao, parametros: validarParametros(convencao.parametros) };
}

function taxaNoPeriodo(
  mestreBps: number,
  convencao: ConvencaoSnapshot | null,
  periodo: PeriodoCompetencia,
  chave: 'adicionalHe50Bps' | 'adicionalHe100Bps' | 'adicionalNoturnoBps',
): number {
  const cobertura = coberturaDaConvencao(convencao, periodo);
  if (cobertura === 'AUSENTE') return mestreBps;

  const taxa = confrontar(mestreBps, convencao?.parametros[chave]);
  if (taxa !== mestreBps && cobertura === 'PARCIAL') {
    throw new Error('minutos sem rateio por vigencia da convencao');
  }
  return taxa;
}

function validarHoras(consolidado: SnapshotConsolidado): void {
  const {
    minutosHe50,
    minutosHe100,
    minutosNoturnos,
    horasTrabalhadasMinutos,
  } = consolidado;
  if (
    minutosHe50 + minutosHe100 > horasTrabalhadasMinutos ||
    minutosNoturnos > horasTrabalhadasMinutos
  ) {
    throw new Error('minutos de proventos invalidos');
  }
}

export type ResultadoProventos = { verbas: VerbaCalculada[]; avisos: string[] };

function verbasDeHorasExtras(
  e: EntradaProventos,
  consolidado: SnapshotConsolidado,
  periodo: PeriodoCompetencia,
  convencao: ConvencaoSnapshot | null,
): VerbaCalculada[] {
  if (consolidado.minutosHe50 + consolidado.minutosHe100 === 0) return [];
  const taxas: ParametrosConvencao = {};
  if (consolidado.minutosHe50 > 0) {
    taxas.adicionalHe50Bps = taxaNoPeriodo(
      e.mestre.adicionalHe50Bps,
      convencao,
      periodo,
      'adicionalHe50Bps',
    );
  }
  if (consolidado.minutosHe100 > 0) {
    taxas.adicionalHe100Bps = taxaNoPeriodo(
      e.mestre.adicionalHe100Bps,
      convencao,
      periodo,
      'adicionalHe100Bps',
    );
  }
  return calcularHorasExtras(
    consolidado,
    salarioDasHoras(e.salarioVigente, periodo),
    e.mestre,
    taxas,
  );
}

function verbasDeNoturno(
  e: EntradaProventos,
  consolidado: SnapshotConsolidado,
  periodo: PeriodoCompetencia,
  convencao: ConvencaoSnapshot | null,
): VerbaCalculada[] {
  if (consolidado.minutosNoturnos === 0) return [];
  const nominal = salarioDasHoras(e.salarioVigente, periodo);
  const adicional = taxaNoPeriodo(
    e.mestre.adicionalNoturnoBps,
    convencao,
    periodo,
    'adicionalNoturnoBps',
  );
  return [
    {
      codigo: 'ADICIONAL_NOTURNO',
      evento: 'PROVENTO',
      valor: arredondarFracao(
        BigInt(nominal) *
          BigInt(consolidado.minutosNoturnos) *
          60n *
          BigInt(adicional),
        BigInt(e.mestre.minutosMensais) *
          BigInt(e.mestre.horaNoturnaMinutos) *
          10_000n,
      ),
    },
  ];
}

export const MENSAGEM_ADICIONAL_COM_AFASTAMENTO =
  'adicional com afastamento no mes depende de definicao do contador';

// Insalubridade e periculosidade no mes com afastamento: a base ainda nao foi definida pelo contador.
function exigirAdicionaisSemAfastamento(
  mestre: MestreParametros,
  consolidado: SnapshotConsolidado,
): void {
  const comRisco =
    (mestre.insalubridadeBps ?? 0) > 0 || (mestre.periculosidadeBps ?? 0) > 0;
  if (comRisco && consolidado.afastamentos.length > 0) {
    throw new Error(MENSAGEM_ADICIONAL_COM_AFASTAMENTO);
  }
}

// Salario-base: sem ferias nem afastamento, proporcional aos dias uteis; com eles, salario / 30 x dias corridos.
function salarioBaseDoMes(
  e: EntradaProventos,
  periodo: PeriodoCompetencia,
  diasUteis: readonly string[],
  consolidado: SnapshotConsolidado,
): Centavos {
  const cobertos = diasCorridosCobertos(periodo, consolidado);
  if (cobertos === 0) {
    const proporcional = salarioProporcional(
      e.salarioVigente,
      [...diasUteis],
      consolidado.diasUteisMes,
    );
    return arredondarFracao(proporcional.numerador, proporcional.denominador);
  }
  return salarioBaseCorrido(
    salarioDasHoras(e.salarioVigente, periodo),
    periodo,
    cobertos,
  );
}

function verbasDeAdicionaisDeRisco(
  e: EntradaProventos,
  salarioCheio: ReturnType<typeof salarioProporcional>,
): VerbaCalculada[] {
  const verbas: VerbaCalculada[] = [];
  const insalubridade = e.mestre.insalubridadeBps ?? 0;
  if (insalubridade > 0) {
    if (!inteiroNaFaixa(e.tabelas.salarioMinimo, 1, Number.MAX_SAFE_INTEGER)) {
      throw new Error('salario minimo invalido');
    }
    verbas.push({
      codigo: 'INSALUBRIDADE',
      evento: 'PROVENTO',
      valor: arredondarFracao(
        BigInt(e.tabelas.salarioMinimo) * BigInt(insalubridade),
        10_000n,
      ),
    });
  }
  const periculosidade = e.mestre.periculosidadeBps ?? 0;
  if (periculosidade > 0) {
    verbas.push({
      codigo: 'PERICULOSIDADE',
      evento: 'PROVENTO',
      valor: arredondarFracao(
        salarioCheio.numerador * BigInt(periculosidade),
        salarioCheio.denominador * 10_000n,
      ),
    });
  }
  return verbas;
}

// Proventos do mes e avisos dos afastamentos. Ferias, afastamento e DSR entram depois do salario-base.
export function apurarProventos(e: EntradaProventos): ResultadoProventos {
  const periodo = periodoDaCompetencia(e.competencia);
  validarMestre(e.mestre);
  const { periodoAplicavel, diasUteisAplicaveis } = prepararCalendario(
    e.calendario,
    periodo,
    e.consolidado.diasUteisMes,
  );
  const consolidado = exigirSnapshotPronto(e.consolidado, periodo);
  const convencao = convencaoValidada(e.convenio);
  validarHoras(consolidado);
  exigirAdicionaisSemAfastamento(e.mestre, consolidado);
  const salarioBase = salarioBaseDoMes(
    e,
    periodoAplicavel,
    diasUteisAplicaveis,
    consolidado,
  );
  const horasExtras = verbasDeHorasExtras(
    e,
    consolidado,
    periodoAplicavel,
    convencao,
  );
  const ausencias = verbasDeAusencias({
    ausencias: consolidado,
    salarioVigente: e.salarioVigente,
    periodo: periodoAplicavel,
    dias: diasDoIntervalo(periodoAplicavel.de, periodoAplicavel.ate),
  });
  const verbas: VerbaCalculada[] = [
    {
      codigo: 'SALARIO_BASE',
      evento: 'PROVENTO',
      valor: salarioBase,
    },
    ...verbasDeNoturno(e, consolidado, periodoAplicavel, convencao),
    ...horasExtras,
    ...calcularDsrHorasExtras(
      horasExtras,
      consolidado.diasUteisMes,
      consolidado.diasRepousoMes,
    ),
    ...ausencias.verbas,
    ...verbasDeAdicionaisDeRisco(
      e,
      salarioProporcional(
        e.salarioVigente,
        diasUteisAplicaveis,
        consolidado.diasUteisMes,
      ),
    ),
  ];
  return { verbas, avisos: ausencias.avisos };
}

export function calcularProventos(e: EntradaProventos): VerbaCalculada[] {
  return apurarProventos(e).verbas;
}

export function avisosProventos(
  e: Pick<
    EntradaProventos,
    'competencia' | 'calendario' | 'consolidado' | 'salarioVigente' | 'convenio'
  >,
): string[] {
  const convencao = convencaoValidada(e.convenio);
  const piso = convencao?.parametros.pisoSalarialCentavos;
  if (!convencao || piso === undefined) return [];
  const { diasUteisAplicaveis } = prepararCalendario(
    e.calendario,
    periodoDaCompetencia(e.competencia),
    e.consolidado.diasUteisMes,
  );
  return diasUteisAplicaveis.some(
    (dia) =>
      contemDia(convencao.de, convencao.ate, dia) &&
      remuneracaoEm(e.salarioVigente, dia).valor < piso,
  )
    ? ['salario abaixo do piso da convencao']
    : [];
}
