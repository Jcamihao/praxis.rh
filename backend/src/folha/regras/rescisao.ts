import { accruedDecimo, type MesDoAno } from './decimo';
import { basesDe, contarDependentes } from './deducoes';
import type { EntradaLinha } from './motor';
import { descontosIsolados } from './tributacao-isolada';
import { arredondarFracao, inteiroNaFaixa, type Centavos } from './valores';
import type { VerbaCalculada } from './verbas';

export type TipoRescisao =
  'SEM_JUSTA_CAUSA' | 'JUSTA_CAUSA' | 'PEDIDO' | 'ACORDO';
export type AvisoPrevio = 'TRABALHADO' | 'INDENIZADO' | 'NINGUEM';

export type EntradaRescisao = {
  tipo: TipoRescisao;
  aviso: AvisoPrevio;
  // Salario vigente na data do desligamento: vale para o saldo, o 13o e as ferias.
  salarioCentavos: Centavos;
  // Dias trabalhados no mes do desligamento (aviso trabalhado ja entra aqui).
  saldoSalariosDias: number;
  anosCompletosDeVinculo: number;
  feriasVencidasDias: number;
  feriasVencidasForaDoConcessivo: boolean;
  // Avos de ferias do periodo aquisitivo em curso (1 por mes com 15 dias ou mais).
  avosFeriasProporcionais: number;
  // Saldo do FGTS informado pelo usuario (o sistema nao guarda depositos).
  saldoFgtsCentavos: Centavos;
  meses: MesDoAno[];
};

export type EntradaRescisaoCompleta = EntradaRescisao &
  Pick<EntradaLinha, 'mestre' | 'tabelas' | 'dependentes'>;

export type ResultadoRescisao = {
  verbas: VerbaCalculada[];
  proventos: Centavos;
  deducoes: Centavos;
  liquido: Centavos;
  baseFgts: Centavos;
  // Informativo: depositado na conta do FGTS, fora de proventos e liquido.
  multaFgts40: Centavos;
  avisos: string[];
};

type Regra = {
  decimoEFeriasProporcionais: boolean;
  avisoIndenizado: boolean;
  multaFgts: boolean;
  avisoDescontado: boolean;
};
type Parte = { proventos: VerbaCalculada[]; deducoes: VerbaCalculada[] };

export const MENSAGEM_ADICIONAL_NA_RESCISAO =
  'adicional na rescisao depende de definicao do contador';
export const MENSAGEM_PENSAO_NA_RESCISAO =
  'pensao na rescisao depende de definicao do contador';
const MENSAGEM_ACORDO = 'rescisao por acordo depende de definicao do contador';
const MENSAGEM_FERIAS_FORA_DO_CONCESSIVO =
  'ferias vencidas fora do periodo concessivo dependem de definicao do contador';
const MENSAGEM_COMBINACAO = 'combinacao de aviso e rescisao invalida';
const MENSAGEM_DADOS = 'dados da rescisao invalidos';
const MENSAGEM_DECIMO_SEM_DADO = 'decimo com meses sem dado de variaveis';
const AVISO_PROJETADO =
  'aviso indenizado conta para o 13o e as ferias proporcionais';
const AVISO_NAO_CUMPRIDO = 'aviso nao cumprido: 30 dias de salario descontados';
const AVISO_MULTA_FGTS =
  'multa depositada na conta do FGTS, nao paga na rescisao';
const AVISO_LIQUIDO_NEGATIVO = 'liquido negativo';

const MAXIMO_SEGURO = Number.MAX_SAFE_INTEGER;
const DIAS_DO_MES = 30;
const DIAS_POR_AVO_DE_AVISO = 30;
const AVISO_BASE_DIAS = 30;
const AVISO_DIAS_POR_ANO = 3;
const AVISO_MAXIMO_DIAS = 90;
const MESES_DO_ANO = 12;
const MULTA_FGTS_PERCENTUAL = 40n;
const FGTS_BASE_PERCENTUAL = 8n;

// Combinação de tipo e aviso define o que a rescisão inclui.
const REGRAS: Record<string, Regra> = {
  'SEM_JUSTA_CAUSA/TRABALHADO': {
    decimoEFeriasProporcionais: true,
    avisoIndenizado: false,
    multaFgts: true,
    avisoDescontado: false,
  },
  'SEM_JUSTA_CAUSA/INDENIZADO': {
    decimoEFeriasProporcionais: true,
    avisoIndenizado: true,
    multaFgts: true,
    avisoDescontado: false,
  },
  'PEDIDO/TRABALHADO': {
    decimoEFeriasProporcionais: true,
    avisoIndenizado: false,
    multaFgts: false,
    avisoDescontado: false,
  },
  'PEDIDO/NINGUEM': {
    decimoEFeriasProporcionais: true,
    avisoIndenizado: false,
    multaFgts: false,
    avisoDescontado: true,
  },
  'JUSTA_CAUSA/NINGUEM': {
    decimoEFeriasProporcionais: false,
    avisoIndenizado: false,
    multaFgts: false,
    avisoDescontado: false,
  },
};

function regraDe(tipo: TipoRescisao, aviso: AvisoPrevio): Regra {
  if (tipo === 'ACORDO') throw new Error(MENSAGEM_ACORDO);
  const regra = REGRAS[`${tipo}/${aviso}`];
  if (!regra) throw new Error(MENSAGEM_COMBINACAO);
  return regra;
}

function exigirDados(e: EntradaRescisaoCompleta): void {
  const dadosValidos =
    inteiroNaFaixa(e.salarioCentavos, 0, MAXIMO_SEGURO) &&
    inteiroNaFaixa(e.saldoSalariosDias, 0, DIAS_DO_MES) &&
    inteiroNaFaixa(e.anosCompletosDeVinculo, 0, 100) &&
    inteiroNaFaixa(e.feriasVencidasDias, 0, 365) &&
    inteiroNaFaixa(e.avosFeriasProporcionais, 0, MESES_DO_ANO) &&
    inteiroNaFaixa(e.saldoFgtsCentavos, 0, MAXIMO_SEGURO);
  if (!dadosValidos) throw new Error(MENSAGEM_DADOS);
}

function exigirSemBloqueios(e: EntradaRescisaoCompleta): void {
  const { insalubridadeBps, periculosidadeBps, pencao } = e.mestre;
  if ((insalubridadeBps ?? 0) > 0 || (periculosidadeBps ?? 0) > 0) {
    throw new Error(MENSAGEM_ADICIONAL_NA_RESCISAO);
  }
  if (pencao) throw new Error(MENSAGEM_PENSAO_NA_RESCISAO);
  if (e.feriasVencidasForaDoConcessivo && e.feriasVencidasDias > 0) {
    throw new Error(MENSAGEM_FERIAS_FORA_DO_CONCESSIVO);
  }
}

// Aviso indenizado: 30 dias + 3 por ano completo, máximo 90 (Lei 12.506/2011).
export function diasDoAvisoPrevio(anosCompletos: number): number {
  return Math.min(
    AVISO_MAXIMO_DIAS,
    AVISO_BASE_DIAS + AVISO_DIAS_POR_ANO * anosCompletos,
  );
}

function comValor(
  codigo: VerbaCalculada['codigo'],
  evento: VerbaCalculada['evento'],
  valor: Centavos,
): VerbaCalculada[] {
  return valor > 0 ? [{ codigo, evento, valor }] : [];
}

function verbasDoSaldo(e: EntradaRescisaoCompleta): Parte {
  const valor = arredondarFracao(
    BigInt(e.salarioCentavos) * BigInt(e.saldoSalariosDias),
    BigInt(DIAS_DO_MES),
  );
  const { inss, irrf } = descontosIsolados(
    valor,
    contarDependentes(e, 'IRRF'),
    e.tabelas,
  );
  return {
    proventos: comValor('SALDO_SALARIO', 'PROVENTO', valor),
    deducoes: [
      ...comValor('INSS', 'DEDUCAO', inss),
      ...comValor('IRRF', 'DEDUCAO', irrf),
    ],
  };
}

function verbasDoDecimo(
  e: EntradaRescisaoCompleta,
  regra: Regra,
  avosProjetados: number,
): Parte {
  if (!regra.decimoEFeriasProporcionais) return { proventos: [], deducoes: [] };
  const apuracao = accruedDecimo({
    salarioCentavos: e.salarioCentavos,
    meses: e.meses,
    avosProjetados,
  });
  if (apuracao.pendencias.length > 0) {
    throw new Error(MENSAGEM_DECIMO_SEM_DADO);
  }
  const { inss, irrf } = descontosIsolados(
    apuracao.valor,
    contarDependentes(e, 'IRRF'),
    e.tabelas,
  );
  return {
    proventos: comValor('DECIMO_PROPORCIONAL', 'PROVENTO', apuracao.valor),
    deducoes: [
      ...comValor('DECIMO_INSS', 'DEDUCAO', inss),
      ...comValor('DECIMO_IRRF', 'DEDUCAO', irrf),
    ],
  };
}

// Terço embutido na verba (uma verba, uma arredondagem), como ABONO_FERIAS. Indenizatório.
function verbasDeFerias(
  e: EntradaRescisaoCompleta,
  regra: Regra,
  avosProjetados: number,
): VerbaCalculada[] {
  const salario = BigInt(e.salarioCentavos);
  const vencidas = comValor(
    'FERIAS_VENCIDAS',
    'PROVENTO',
    arredondarFracao(salario * BigInt(e.feriasVencidasDias) * 4n, 90n),
  );
  if (!regra.decimoEFeriasProporcionais) return vencidas;
  const avos = Math.min(
    MESES_DO_ANO,
    e.avosFeriasProporcionais + avosProjetados,
  );
  return [
    ...vencidas,
    ...comValor(
      'FERIAS_PROPORCIONAIS',
      'PROVENTO',
      arredondarFracao(salario * BigInt(avos) * 4n, 36n),
    ),
  ];
}

function verbasDoAviso(
  e: EntradaRescisaoCompleta,
  regra: Regra,
  diasAviso: number,
): Parte {
  const salario = BigInt(e.salarioCentavos);
  return {
    proventos: regra.avisoIndenizado
      ? comValor(
          'AVISO_INDENIZADO',
          'PROVENTO',
          arredondarFracao(salario * BigInt(diasAviso), BigInt(DIAS_DO_MES)),
        )
      : [],
    deducoes: regra.avisoDescontado
      ? comValor('AVISO_DESCONTADO', 'DEDUCAO', e.salarioCentavos)
      : [],
  };
}

// Multa = 40% x (saldo FGTS informado + 8% x base FGTS da rescisão). Fórmula a validar.
function multaDoFgts(
  e: EntradaRescisaoCompleta,
  regra: Regra,
  baseFgts: Centavos,
): Centavos {
  if (!regra.multaFgts) return 0;
  const saldoEmOitavos =
    BigInt(e.saldoFgtsCentavos) * 100n +
    FGTS_BASE_PERCENTUAL * BigInt(baseFgts);
  return arredondarFracao(saldoEmOitavos * MULTA_FGTS_PERCENTUAL, 10_000n);
}

function somar(verbas: VerbaCalculada[]): Centavos {
  return verbas.reduce((total, verba) => total + verba.valor, 0);
}

function avisosDoResultado(
  regra: Regra,
  diasAviso: number,
  multa: Centavos,
  liquido: Centavos,
): string[] {
  return [
    ...(diasAviso > 0 ? [AVISO_PROJETADO] : []),
    ...(regra.avisoDescontado ? [AVISO_NAO_CUMPRIDO] : []),
    ...(multa > 0 ? [AVISO_MULTA_FGTS] : []),
    ...(liquido < 0 ? [AVISO_LIQUIDO_NEGATIVO] : []),
  ];
}

export function calcularRescisao(
  e: EntradaRescisaoCompleta,
): ResultadoRescisao {
  const regra = regraDe(e.tipo, e.aviso);
  exigirDados(e);
  exigirSemBloqueios(e);

  const diasAviso = regra.avisoIndenizado
    ? diasDoAvisoPrevio(e.anosCompletosDeVinculo)
    : 0;
  const avosProjetados = Math.floor(diasAviso / DIAS_POR_AVO_DE_AVISO);
  const saldo = verbasDoSaldo(e);
  const decimo = verbasDoDecimo(e, regra, avosProjetados);
  const aviso = verbasDoAviso(e, regra, diasAviso);
  const proventos = [
    ...saldo.proventos,
    ...decimo.proventos,
    ...verbasDeFerias(e, regra, avosProjetados),
    ...aviso.proventos,
  ];
  const baseFgts = basesDe(proventos).baseFgts;
  const multaFgts40 = multaDoFgts(e, regra, baseFgts);
  const deducoes = [...saldo.deducoes, ...decimo.deducoes, ...aviso.deducoes];
  const totalProventos = somar(proventos);
  const totalDeducoes = somar(deducoes);
  const liquido = totalProventos - totalDeducoes;
  return {
    verbas: [...proventos, ...deducoes],
    proventos: totalProventos,
    deducoes: totalDeducoes,
    liquido,
    baseFgts,
    multaFgts40,
    avisos: avisosDoResultado(regra, diasAviso, multaFgts40, liquido),
  };
}
