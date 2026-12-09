import {
  descontosIsolados,
  type DescontosIsolados,
} from './tributacao-isolada';
import type { TabelasResolvidas } from './tabelas';
import { arredondarFracao, inteiroNaFaixa, type Centavos } from './valores';

export type MesDoAno = {
  mes: number;
  diasDeVinculo: number;
  // HE e adicionais do mes. null = mes sem dado: vira pendencia se o mes gera avo.
  variaveisCentavos: Centavos | null;
};

export type EntradaDecimo = {
  // Salario vigente na data do calculo: vale para todos os avos.
  salarioCentavos: Centavos;
  meses: MesDoAno[];
  avosProjetados?: number;
};

export type ApuracaoDecimo = {
  valor: Centavos;
  avos: number;
  pendencias: number[];
};

export type ParcelasDecimo = DescontosIsolados & {
  primeira: Centavos;
  segunda: Centavos;
};

const MESES_DO_ANO = 12;
const DIAS_PARA_AVO = 15;
const MAXIMO_DIAS = 31;
const MENSAGEM_DADOS = 'dados do decimo invalidos';

function exigirMes(mes: MesDoAno): void {
  const variaveisValidas =
    mes.variaveisCentavos === null ||
    inteiroNaFaixa(mes.variaveisCentavos, 0, Number.MAX_SAFE_INTEGER);
  if (
    !inteiroNaFaixa(mes.mes, 1, MESES_DO_ANO) ||
    !inteiroNaFaixa(mes.diasDeVinculo, 0, MAXIMO_DIAS) ||
    !variaveisValidas
  ) {
    throw new Error(MENSAGEM_DADOS);
  }
}

function exigirEntrada(entrada: EntradaDecimo): void {
  const meses = entrada.meses;
  const mesesUnicos = new Set(meses.map((mes) => mes.mes)).size;
  if (
    !inteiroNaFaixa(entrada.salarioCentavos, 0, Number.MAX_SAFE_INTEGER) ||
    !inteiroNaFaixa(entrada.avosProjetados ?? 0, 0, MESES_DO_ANO) ||
    meses.length > MESES_DO_ANO ||
    mesesUnicos !== meses.length
  ) {
    throw new Error(MENSAGEM_DADOS);
  }
  meses.forEach(exigirMes);
}

// 13o acumulado = salario vigente + media mensal de variaveis, x avos / 12.
// A media usa so os meses que geram avo (15 dias ou mais), na soma e no divisor.
// Mes de avo sem dado nao entra no valor (pendencia). Uma arredondagem no total.
export function accruedDecimo(entrada: EntradaDecimo): ApuracaoDecimo {
  exigirEntrada(entrada);
  const projetados = entrada.avosProjetados ?? 0;
  if (!entrada.meses.some((mes) => mes.diasDeVinculo > 0)) {
    throw new Error('decimo sem vinculo no ano');
  }
  const mesesComAvo = entrada.meses.filter(
    (mes) => mes.diasDeVinculo >= DIAS_PARA_AVO,
  );
  const pendencias = mesesComAvo
    .filter((mes) => mes.variaveisCentavos === null)
    .map((mes) => mes.mes);
  const comDado = mesesComAvo.filter((mes) => mes.variaveisCentavos !== null);
  const avos = Math.min(MESES_DO_ANO, comDado.length + projetados);
  const salario = BigInt(entrada.salarioCentavos);
  const n = BigInt(comDado.length);
  const valor =
    n === 0n
      ? arredondarFracao(salario * BigInt(avos), BigInt(MESES_DO_ANO))
      : arredondarFracao(
          (salario * n + somaDasVariaveis(comDado)) * BigInt(avos),
          BigInt(MESES_DO_ANO) * n,
        );
  return { valor, avos, pendencias };
}

function somaDasVariaveis(meses: MesDoAno[]): bigint {
  return meses.reduce(
    (total, mes) => total + BigInt(mes.variaveisCentavos ?? 0),
    0n,
  );
}

export function parcelasDecimo(
  valor: Centavos,
  dependentesIrrf: number,
  tabelas: Pick<TabelasResolvidas, 'inss' | 'irrf'>,
): ParcelasDecimo {
  const descontos = descontosIsolados(valor, dependentesIrrf, tabelas);
  const primeira = arredondarFracao(BigInt(valor), 2n);
  return { primeira, segunda: valor - primeira, ...descontos };
}
