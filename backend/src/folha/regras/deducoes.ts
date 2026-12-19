import {
  apurarProventos,
  avisosProventos,
  exigirSnapshotPronto,
  type EntradaLinha,
  type LinhaCalculada,
  type Pencao,
} from './motor';
import { inssDe, irrfDe, salarioFamiliaDe } from './tabelas';
import {
  arredondarFracao,
  inteiroNaFaixa,
  paraCentavos,
  type Centavos,
} from './valores';
import { avisosDeAusencias, diasSemSalarioBase } from './proventos-ausencias';
import { descontosDasVerbas } from './descontos';
import {
  exigirSaldoSemSalarioBase,
  tratamentoDe,
  type CodigoVerba,
  type VerbaCalculada,
} from './verbas';
import {
  periodoDaCompetencia,
  prepararCalendario,
  remuneracaoEm,
  salarioProporcional,
} from './vigencias-salariais';

type Bases = Pick<LinhaCalculada, 'baseInss' | 'baseIrrf' | 'baseFgts'>;
type Dias = { comBeneficio: bigint; mes: bigint; aplicaveis: bigint };
type Vinculo = {
  snapshot: ReturnType<typeof exigirSnapshotPronto>;
  diasAplicaveis: string[];
  diasSemSalario: number;
};
type Apuracao = {
  deducoes: VerbaCalculada[];
  salarioFamilia: Centavos;
  bases: Bases;
  avisos: string[];
};

const TETO_VT_BPS = 600n; // 6% do salario-base, em bps
const AVISO_FALTA_EXCEDE = 'falta excede salario';

function exigirCentavos(valor: Centavos, erro: string): void {
  if (!inteiroNaFaixa(valor, 0, Number.MAX_SAFE_INTEGER)) throw new Error(erro);
}

function adicionarDeducao(
  verbas: VerbaCalculada[],
  codigo: CodigoVerba,
  valor: Centavos,
): void {
  if (valor > 0) verbas.push({ codigo, evento: 'DEDUCAO', valor });
}

export function contarDependentes(
  e: Pick<EntradaLinha, 'dependentes'>,
  tipo: EntradaLinha['dependentes'][number]['tipo'],
): number {
  return e.dependentes.filter((dependente) => dependente.tipo === tipo).length;
}

function salarioBaseDe(proventos: VerbaCalculada[]): Centavos {
  const salarios = proventos.filter((verba) => verba.codigo === 'SALARIO_BASE');
  if (
    proventos.some((verba) => verba.evento !== 'PROVENTO') ||
    salarios.length !== 1
  ) {
    throw new Error('proventos invalidos para deducoes');
  }
  return salarios[0].valor;
}

export function basesDe(verbas: VerbaCalculada[]): Bases {
  let inss = 0n;
  let irrf = 0n;
  let fgts = 0n;
  for (const { codigo, evento, valor } of verbas) {
    exigirCentavos(valor, 'valor de verba invalido');
    const tratamento = tratamentoDe(codigo);
    const montante = evento === 'DEDUCAO' ? -BigInt(valor) : BigInt(valor);
    if (tratamento.tributavelInss) inss += montante;
    if (tratamento.tributavelIrrf) irrf += montante;
    if (tratamento.baseFgts) fgts += montante;
  }
  if (inss < 0n || irrf < 0n || fgts < 0n)
    throw new Error('base tributavel negativa');
  return {
    baseInss: paraCentavos(inss),
    baseIrrf: paraCentavos(irrf),
    baseFgts: paraCentavos(fgts),
  };
}

function validarSalarios(
  e: EntradaLinha,
  diasAplicaveis: string[],
  diasUteisMes: number,
): void {
  salarioProporcional(e.salarioVigente, diasAplicaveis, diasUteisMes);
}

function apurarVinculo(e: EntradaLinha): Vinculo {
  const periodo = periodoDaCompetencia(e.competencia);
  const snapshot = exigirSnapshotPronto(e.consolidado, periodo);
  const { diasUteisAplicaveis } = prepararCalendario(
    e.calendario,
    periodo,
    snapshot.diasUteisMes,
  );
  validarSalarios(e, diasUteisAplicaveis, snapshot.diasUteisMes);
  if (
    snapshot.faltasInjustificadas + snapshot.faltasComAtestado >
    diasUteisAplicaveis.length
  ) {
    throw new Error('faltas excedem dias uteis do vinculo');
  }
  return {
    snapshot,
    diasAplicaveis: diasUteisAplicaveis,
    diasSemSalario: diasSemSalarioBase(diasUteisAplicaveis, snapshot).length,
  };
}

// FALTA e DSR_FALTA saem da fração exata (não do valor já arredondado) e são limitados ao
// salário-base proporcional: a linha sai com aviso, sem base negativa.
function deduzirFaltas(
  e: EntradaLinha,
  { snapshot, diasAplicaveis }: Vinculo,
  salarioBase: Centavos,
  verbas: VerbaCalculada[],
): string[] {
  const faltas = snapshot.faltasInjustificadas;
  if (faltas === 0) return [];

  const salarioMensalNominal = remuneracaoEm(
    e.salarioVigente,
    diasAplicaveis[0],
  ).valor;
  if (
    diasAplicaveis.some(
      (dia) =>
        remuneracaoEm(e.salarioVigente, dia).valor !== salarioMensalNominal,
    )
  ) {
    throw new Error('falta em mes com reajuste exige as datas das faltas');
  }
  const numerador = BigInt(salarioMensalNominal) * BigInt(faltas);
  const divisor = BigInt(snapshot.diasUteisMes);
  const falta = arredondarFracao(numerador, divisor);
  const dsr = arredondarFracao(numerador, divisor * 5n);
  const faltaLimitada = Math.min(falta, salarioBase);
  const dsrLimitado = Math.min(dsr, salarioBase - faltaLimitada);
  adicionarDeducao(verbas, 'FALTA', faltaLimitada);
  adicionarDeducao(verbas, 'DSR_FALTA', dsrLimitado);
  return falta + dsr > salarioBase ? [AVISO_FALTA_EXCEDE] : [];
}

// VT e beneficio so nos dias trabalhados: sem falta, sem ferias e sem afastamento.
function diasDeBeneficio({
  snapshot,
  diasAplicaveis,
  diasSemSalario,
}: Vinculo): Dias {
  return {
    comBeneficio: BigInt(
      diasAplicaveis.length - snapshot.faltasInjustificadas - diasSemSalario,
    ),
    mes: BigInt(snapshot.diasUteisMes),
    aplicaveis: BigInt(diasAplicaveis.length),
  };
}

// Menor entre o custo do VT e 6% do salario-base, ambos proporcionais aos dias com benefício.
function descontoVt(vt: Centavos, salarioBase: Centavos, dias: Dias): Centavos {
  const custoNaEscala = BigInt(vt) * 10_000n * dias.aplicaveis;
  const tetoNaEscala = BigInt(salarioBase) * TETO_VT_BPS * dias.mes;
  if (custoNaEscala <= tetoNaEscala) {
    return arredondarFracao(BigInt(vt) * dias.comBeneficio, dias.mes);
  }
  return arredondarFracao(
    BigInt(salarioBase) * TETO_VT_BPS * dias.comBeneficio,
    dias.aplicaveis * 10_000n,
  );
}

function descontarBeneficios(
  e: EntradaLinha,
  salarioBase: Centavos,
  dias: Dias,
  verbas: VerbaCalculada[],
): void {
  const vt = e.mestre.vtValorCentavos ?? 0;
  const beneficio = e.mestre.beneficioValorCentavos ?? 0;
  exigirCentavos(vt, 'valor de vt invalido');
  exigirCentavos(beneficio, 'valor de beneficio invalido');
  adicionarDeducao(verbas, 'VT', descontoVt(vt, salarioBase, dias));
  adicionarDeducao(
    verbas,
    'BENEFICIO',
    arredondarFracao(BigInt(beneficio) * dias.comBeneficio, dias.mes),
  );
}

function valorDaPencao(
  pencao: Pencao | null,
  baseInss: Centavos,
  inss: Centavos,
): Centavos {
  if (!pencao) return 0;
  if (pencao.tipo === 'FIXO') {
    if (!inteiroNaFaixa(pencao.valorCentavos, 0, Number.MAX_SAFE_INTEGER)) {
      throw new Error('pensao invalida');
    }
    return pencao.valorCentavos;
  }
  if (!inteiroNaFaixa(pencao.percentualBps, 1, 10_000)) {
    throw new Error('pensao invalida');
  }
  return arredondarFracao(
    BigInt(baseInss - inss) * BigInt(pencao.percentualBps),
    10_000n,
  );
}

function apurarDeducoes(
  proventos: VerbaCalculada[],
  e: EntradaLinha,
): Apuracao {
  const salarioBase = salarioBaseDe(proventos);
  const vinculo = apurarVinculo(e);
  const deducoes: VerbaCalculada[] = [];
  const avisos = deduzirFaltas(e, vinculo, salarioBase, deducoes);

  const bases = basesDe([...proventos, ...deducoes]);
  const inss = inssDe(bases.baseInss, e.tabelas.inss);
  adicionarDeducao(deducoes, 'INSS', inss);

  const pensao = valorDaPencao(e.mestre.pencao, bases.baseInss, inss);
  adicionarDeducao(deducoes, 'PENSAO', pensao);

  const deducoesLegais = paraCentavos(
    BigInt(inss) +
      BigInt(pensao) +
      BigInt(e.tabelas.irrf.deducaoPorDependente) *
        BigInt(contarDependentes(e, 'IRRF')),
  );
  adicionarDeducao(
    deducoes,
    'IRRF',
    irrfDe(
      { rendimentoTributavel: bases.baseIrrf, deducoesLegais },
      e.tabelas.irrf,
    ),
  );

  descontarBeneficios(e, salarioBase, diasDeBeneficio(vinculo), deducoes);
  exigirCentavos(e.adiantamentosCentavos, 'adiantamento invalido');
  adicionarDeducao(deducoes, 'ADIANTAMENTO', e.adiantamentosCentavos);

  const salarioFamilia = salarioFamiliaDe(
    bases.baseInss,
    contarDependentes(e, 'SALARIO_FAMILIA'),
    e.tabelas.salarioFamilia,
  );
  return { deducoes, salarioFamilia, bases, avisos };
}

export function calcularDeducoes(
  proventos: VerbaCalculada[],
  e: EntradaLinha,
): VerbaCalculada[] {
  return apurarDeducoes(proventos, e).deducoes;
}

function somarVerbas(verbas: VerbaCalculada[]): Centavos {
  return paraCentavos(
    verbas.reduce((total, { valor }) => total + BigInt(valor), 0n),
  );
}

export function comporLinha(e: EntradaLinha): LinhaCalculada {
  const { verbas: proventos, avisos: avisosDoMes } = apurarProventos(e);
  exigirSaldoSemSalarioBase(proventos.map((verba) => verba.codigo));
  const apuracao = apurarDeducoes(proventos, e);
  if (apuracao.salarioFamilia > 0) {
    proventos.push({
      codigo: 'SALARIO_FAMILIA',
      evento: 'PROVENTO',
      valor: apuracao.salarioFamilia,
    });
  }
  const totalProventos = somarVerbas(proventos);
  const descontos = descontosDasVerbas(
    [...proventos, ...apuracao.deducoes],
    e.descontosAprovados ?? [],
  );
  const deducoes = [...apuracao.deducoes, ...descontos.verbas];
  const totalDeducoes = somarVerbas(deducoes);
  const liquido = totalProventos - totalDeducoes;
  const avisos = [
    ...apuracao.avisos,
    ...avisosDoMes,
    ...avisosProventos(e),
    ...avisosDeAusencias(e.consolidado.faltasDescartadas, proventos),
    ...descontos.avisos,
  ];
  if (liquido < 0) avisos.push('liquido negativo');
  return {
    verbas: [...proventos, ...deducoes],
    ...apuracao.bases,
    proventos: totalProventos,
    deducoes: totalDeducoes,
    liquido,
    avisos,
  };
}
