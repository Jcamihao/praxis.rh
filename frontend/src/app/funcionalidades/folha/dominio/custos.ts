import { reais } from './folha';

export type TotaisCustos = {
  proventos: number;
  deducoes: number;
  liquido: number;
  baseInss: number;
  baseIrrf: number;
  baseFgts: number;
};

export type EncargosCustos = {
  simples: boolean;
  fgts8: number;
  cpp20: number;
  rat: number;
  total: number;
};

/** Custo apurado de uma empresa no ano (CONTRATO-FOLHA 10-F). Valores em centavos. */
export type CustosEmpresa = {
  empresaClienteId: string;
  ano: number;
  competenciasFechadas: number;
  totais: TotaisCustos;
  encargos: EncargosCustos;
};

export type CartaoCusto = {
  rotulo: string;
  valor: string;
  ajuda: string | null;
  escuro: boolean;
};

export function cartoesTotais(totais: TotaisCustos): CartaoCusto[] {
  return [
    {
      rotulo: 'Proventos',
      valor: reais(totais.proventos),
      ajuda: null,
      escuro: false,
    },
    {
      rotulo: 'Deduções',
      valor: reais(totais.deducoes),
      ajuda: null,
      escuro: false,
    },
    {
      rotulo: 'Líquido',
      valor: reais(totais.liquido),
      ajuda: null,
      escuro: true,
    },
  ];
}

export function cartoesEncargos(encargos: EncargosCustos): CartaoCusto[] {
  const ajudaDoSimples = encargos.simples ? 'Dentro do DAS.' : null;
  return [
    {
      rotulo: 'FGTS (8%)',
      valor: reais(encargos.fgts8),
      ajuda: '8% sobre a base.',
      escuro: false,
    },
    {
      rotulo: 'CPP (20%)',
      valor: reais(encargos.cpp20),
      ajuda: ajudaDoSimples ?? '20% sobre a base.',
      escuro: false,
    },
    {
      rotulo: 'RAT',
      valor: reais(encargos.rat),
      ajuda: ajudaDoSimples ?? 'Grau de risco × FAP sobre a base.',
      escuro: false,
    },
  ];
}
