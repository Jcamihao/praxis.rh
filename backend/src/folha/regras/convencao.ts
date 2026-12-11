import type { PeriodoCompetencia } from './entrada';

// Convencao coletiva como PARAMETROS NOMEADOS (design, secao de convencoes). Nada de expressao
// livre nem script: a convencao so pode ajustar as alavancas abaixo, e o motor confronta com a
// lei escolhendo o MAIS BENEFICO AO EMPREGADO. `pisoSalarialCentavos` nao altera cadastro: vira
// aviso na linha do motor (decisao registrada no plano da fase A, task 4).
export type ParametrosConvencao = {
  adicionalHe50Bps?: number;
  adicionalHe100Bps?: number;
  adicionalNoturnoBps?: number;
  pisoSalarialCentavos?: number;
  limiteHeMensalMinutos?: number;
  diasAvisoPrevio?: number;
};

export type ConvencaoSnapshot = {
  id: string;
  nome: string;
  de: string; // dia civil ISO
  ate: string | null;
  parametros: ParametrosConvencao;
};

// O mais benéfico ao empregado: percentuais/piso/dias, maior vence; para o limite de HE mensal
// o maior limite tambem e o mais benéfico. Sem parametro da convencao, a lei segue sozinha.
export function confrontar<T extends number>(
  legal: T,
  convencao: T | undefined,
): T {
  return convencao === undefined ? legal : (Math.max(legal, convencao) as T);
}

export function coberturaDaConvencao(
  convencao: ConvencaoSnapshot | null,
  periodo: PeriodoCompetencia,
): 'AUSENTE' | 'PARCIAL' | 'INTEGRAL' {
  if (
    !convencao ||
    convencao.de > periodo.ate ||
    (convencao.ate !== null && convencao.ate < periodo.de)
  ) {
    return 'AUSENTE';
  }
  return convencao.de <= periodo.de &&
    (convencao.ate === null || convencao.ate >= periodo.ate)
    ? 'INTEGRAL'
    : 'PARCIAL';
}

const FAIXAS: Record<keyof ParametrosConvencao, [number, number]> = {
  adicionalHe50Bps: [0, 20_000],
  adicionalHe100Bps: [0, 20_000],
  adicionalNoturnoBps: [0, 20_000],
  pisoSalarialCentavos: [1, 100_000_000],
  limiteHeMensalMinutos: [1, 20_000],
  diasAvisoPrevio: [1, 90],
};

// Validacao fechada (a do DTO nao cobre Json livre): objeto plano, so chaves conhecidas,
// inteiros dentro da faixa. Chave desconhecida = 422 (ninguem inventa parametro no JSON).
export function validarParametros(bruto: unknown): ParametrosConvencao {
  if (typeof bruto !== 'object' || bruto === null || Array.isArray(bruto)) {
    throw new ErroParametros();
  }
  const saida: Record<string, number> = {};
  for (const [chave, valor] of Object.entries(bruto)) {
    if (!Object.hasOwn(FAIXAS, chave)) throw new ErroParametros();
    const faixa = FAIXAS[chave as keyof ParametrosConvencao];
    if (
      typeof valor !== 'number' ||
      !Number.isInteger(valor) ||
      valor < faixa[0] ||
      valor > faixa[1]
    ) {
      throw new ErroParametros();
    }
    saida[chave] = valor;
  }
  return saida;
}

export class ErroParametros extends Error {
  constructor() {
    super('parametros da convencao invalidos');
  }
}
