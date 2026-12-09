import {
  descontosIsolados,
  type DescontosIsolados,
} from './tributacao-isolada';
import { arredondarFracao, inteiroNaFaixa, type Centavos } from './valores';
import type { TabelasResolvidas } from './tabelas';

export type MesDoAno = {
  mes: number;
  diasDeVinculo: number;
  salarioCentavos: Centavos;
  // HE e adicionais do mes. null = mes sem dado: vira pendencia, nunca e presumido.
  variaveisCentavos: Centavos | null;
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
    !inteiroNaFaixa(mes.salarioCentavos, 0, Number.MAX_SAFE_INTEGER) ||
    !variaveisValidas
  ) {
    throw new Error(MENSAGEM_DADOS);
  }
}

// 13o acumulado = soma, por mes com 15 dias ou mais, de (salario do mes + media mensal de variaveis) / 12.
// A media divide as variaveis pelos meses com dado. Uma unica arredondagem no total.
// avosProjetados entra com o salario do ultimo mes de vinculo (aviso indenizado).
export function accruedDecimo(
  meses: MesDoAno[],
  avosProjetados = 0,
): ApuracaoDecimo {
  meses.forEach(exigirMes);
  if (!inteiroNaFaixa(avosProjetados, 0, MESES_DO_ANO)) {
    throw new Error(MENSAGEM_DADOS);
  }
  const comVinculo = meses.filter((mes) => mes.diasDeVinculo > 0);
  if (comVinculo.length === 0) throw new Error('decimo sem vinculo no ano');

  const pendencias = comVinculo
    .filter((mes) => mes.variaveisCentavos === null)
    .map((mes) => mes.mes);
  const comDado = comVinculo.filter((mes) => mes.variaveisCentavos !== null);
  const avosDoAno = comVinculo.filter(
    (mes) => mes.diasDeVinculo >= DIAS_PARA_AVO,
  );
  const avos = Math.min(MESES_DO_ANO, avosDoAno.length + avosProjetados);
  const projetados = avos - avosDoAno.length;
  if (comDado.length === 0) return { valor: 0, avos, pendencias };

  const n = BigInt(comDado.length);
  const somaVariaveis = comDado.reduce(
    (total, mes) => total + BigInt(mes.variaveisCentavos ?? 0),
    0n,
  );
  const salarioDoUltimoMes = BigInt(
    comVinculo.reduce((ultimo, mes) => (mes.mes > ultimo.mes ? mes : ultimo))
      .salarioCentavos,
  );
  const reais = avosDoAno
    .filter((mes) => mes.variaveisCentavos !== null)
    .reduce(
      (total, mes) => total + BigInt(mes.salarioCentavos) * n + somaVariaveis,
      0n,
    );
  const projecao =
    BigInt(projetados) * (salarioDoUltimoMes * n + somaVariaveis);
  return {
    valor: arredondarFracao(reais + projecao, BigInt(MESES_DO_ANO) * n),
    avos,
    pendencias,
  };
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
