import { arredondarFracao, inteiroNaFaixa, type Centavos } from './valores';
import type { VerbaCalculada } from './verbas';

export const AVISO_FERIAS_PERDIDAS =
  'direito a ferias perdido: faltas acima de 32 no periodo aquisitivo';
const ABONO_MAXIMO_DIAS = 10;

// CLT art. 130: faltas injustificadas no periodo aquisitivo fixam os dias de direito. Acima de 32, perde.
export function diasDeDireito(faltas: number): number | null {
  if (!inteiroNaFaixa(faltas, 0, 366)) {
    throw new Error('faltas do periodo aquisitivo invalidas');
  }
  if (faltas <= 5) return 30;
  if (faltas <= 14) return 24;
  if (faltas <= 23) return 18;
  if (faltas <= 32) return 12;
  return null;
}

// Abono (CLT art. 143): no maximo 1/3 dos dias de direito e, em qualquer caso, 10 dias.
export function limiteAbono(diasDireito: number): number {
  return Math.min(ABONO_MAXIMO_DIAS, Math.floor(diasDireito / 3));
}

export type EntradaFerias = {
  salario: Centavos;
  diasGozo: number;
  abonoDias: number;
  faltas: number;
};
export type ResultadoFerias = { verbas: VerbaCalculada[]; avisos: string[] };

export function verbasFerias(entrada: EntradaFerias): ResultadoFerias {
  const { salario, diasGozo, abonoDias, faltas } = entrada;
  if (!inteiroNaFaixa(diasGozo, 0, 31) || !inteiroNaFaixa(abonoDias, 0, 31)) {
    throw new Error('dias de ferias invalidos');
  }
  const direito = diasDeDireito(faltas);
  if (direito === null) return semDireito(diasGozo, abonoDias);
  if (diasGozo > direito) throw new Error('dias de ferias acima do direito');
  if (abonoDias > limiteAbono(direito)) {
    throw new Error('abono acima do limite de ferias');
  }
  return {
    verbas: [
      ...verbasDoGozo(salario, diasGozo),
      ...verbasDoAbono(salario, abonoDias),
    ],
    avisos: [],
  };
}

function semDireito(diasGozo: number, abonoDias: number): ResultadoFerias {
  if (abonoDias > 0) throw new Error('abono sem direito a ferias');
  return { verbas: [], avisos: diasGozo > 0 ? [AVISO_FERIAS_PERDIDAS] : [] };
}

// Salario / 30 x dias; terco = 1/3 do mesmo valor exato. Cada verba arredonda uma vez.
function verbasDoGozo(salario: Centavos, dias: number): VerbaCalculada[] {
  if (dias === 0) return [];
  const numerador = BigInt(salario) * BigInt(dias);
  return [
    {
      codigo: 'FERIAS',
      evento: 'PROVENTO',
      valor: arredondarFracao(numerador, 30n),
    },
    {
      codigo: 'TERCO_FERIAS',
      evento: 'PROVENTO',
      valor: arredondarFracao(numerador, 90n),
    },
  ];
}

// Abono = salario / 30 x dias, mais 1/3 sobre ele: numa so verba, uma so arredondada (x 4 / 90).
function verbasDoAbono(salario: Centavos, dias: number): VerbaCalculada[] {
  if (dias === 0) return [];
  return [
    {
      codigo: 'ABONO_FERIAS',
      evento: 'PROVENTO',
      valor: arredondarFracao(BigInt(salario) * BigInt(dias) * 4n, 90n),
    },
  ];
}
