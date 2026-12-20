import type { Centavos } from './valores';

export type Tratamento = {
  readonly tributavelInss: boolean;
  readonly tributavelIrrf: boolean;
  readonly baseFgts: boolean;
  readonly indenizavel: boolean;
  readonly compensavel: boolean;
};

const REMUNERATORIA: Tratamento = Object.freeze({
  tributavelInss: true,
  tributavelIrrf: true,
  baseFgts: true,
  indenizavel: false,
  compensavel: false,
});
const SEM_INCIDENCIA: Tratamento = Object.freeze({
  tributavelInss: false,
  tributavelIrrf: false,
  baseFgts: false,
  indenizavel: false,
  compensavel: false,
});
const INDENIZAVEL: Tratamento = Object.freeze({
  ...SEM_INCIDENCIA,
  indenizavel: true,
});
// Paga pela empresa e compensada no recolhimento (salario-maternidade): tributa como salario.
const COMPENSAVEL: Tratamento = Object.freeze({
  ...REMUNERATORIA,
  compensavel: true,
});

// Indenizatorio, mas incide FGTS (aviso indenizado, Sumula 305 TST: a validar).
const INDENIZAVEL_COM_BASE_FGTS: Tratamento = Object.freeze({
  ...INDENIZAVEL,
  baseFgts: true,
});

// Só base do FGTS: 1a parcela do 13o (sem INSS nem IRRF).
const SO_BASE_FGTS: Tratamento = Object.freeze({
  ...SEM_INCIDENCIA,
  baseFgts: true,
});

const CATALOGO = {
  SALARIO_BASE: REMUNERATORIA,
  HE50: REMUNERATORIA,
  HE100: REMUNERATORIA,
  ADICIONAL_NOTURNO: REMUNERATORIA,
  INSALUBRIDADE: REMUNERATORIA,
  PERICULOSIDADE: REMUNERATORIA,
  DSR_HE: REMUNERATORIA,
  FERIAS: REMUNERATORIA,
  TERCO_FERIAS: REMUNERATORIA,
  ABONO_FERIAS: INDENIZAVEL,
  SALARIO_FAMILIA: INDENIZAVEL,
  AFASTAMENTO_EMPRESA: REMUNERATORIA,
  SALARIO_MATERNIDADE: COMPENSAVEL,
  INDENIZADO: null,
  INSS: SEM_INCIDENCIA,
  IRRF: SEM_INCIDENCIA,
  PENSAO: SEM_INCIDENCIA,
  FALTA: REMUNERATORIA,
  DSR_FALTA: REMUNERATORIA,
  VT: SEM_INCIDENCIA,
  BENEFICIO: SEM_INCIDENCIA,
  ADIANTAMENTO: SEM_INCIDENCIA,
  DESCONTO_UNIFORME: SEM_INCIDENCIA,
  DESCONTO_PLANO_SAUDE: SEM_INCIDENCIA,
  DESCONTO_OUTROS: SEM_INCIDENCIA,
  ESTORNO_FOLHA: null,
  DECIMO_1A_PARCELA: SO_BASE_FGTS,
  DECIMO_2A_PARCELA: REMUNERATORIA,
  DECIMO_PROPORCIONAL: REMUNERATORIA,
  DECIMO_INSS: SEM_INCIDENCIA,
  DECIMO_IRRF: SEM_INCIDENCIA,
  FERIAS_VENCIDAS: INDENIZAVEL,
  FERIAS_PROPORCIONAIS: INDENIZAVEL,
  AVISO_INDENIZADO: INDENIZAVEL_COM_BASE_FGTS,
  AVISO_DESCONTADO: SEM_INCIDENCIA,
  SALDO_SALARIO: REMUNERATORIA,
} satisfies Record<string, Tratamento | null>;

export type CodigoVerba = keyof typeof CATALOGO;

export type VerbaCalculada = {
  codigo: CodigoVerba;
  evento: 'PROVENTO' | 'DEDUCAO';
  valor: Centavos;
  base?: Centavos;
};

export function tratamentoDe(codigo: CodigoVerba): Tratamento {
  if (!Object.hasOwn(CATALOGO, codigo))
    throw new Error('codigo de verba invalido');
  const tratamento = CATALOGO[codigo];
  if (!tratamento) throw new Error('tratamento da verba pendente');
  return tratamento;
}

const SALDO_E_SALARIO_BASE = ['SALARIO_BASE', 'SALDO_SALARIO'] as const;

// Saldo de salario e salario base do mes sao composicoes diferentes: nunca na mesma linha.
export function exigirSaldoSemSalarioBase(
  codigos: readonly CodigoVerba[],
): void {
  if (SALDO_E_SALARIO_BASE.every((codigo) => codigos.includes(codigo))) {
    throw new Error('saldo de salario nao soma ao salario base do mes');
  }
}
