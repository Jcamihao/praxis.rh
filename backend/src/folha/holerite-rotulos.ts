import type { CodigoVerba } from './regras/verbas';

export type RotuloVerba = { codigo: string; descricao: string };

// Codigo curto (ate 12 caracteres, limite do holerite) e descricao de cada verba do catalogo.
const ROTULOS: Record<CodigoVerba, RotuloVerba> = {
  SALARIO_BASE: { codigo: 'SAL_BASE', descricao: 'Salário base' },
  HE50: { codigo: 'HE50', descricao: 'Horas extras 50%' },
  HE100: { codigo: 'HE100', descricao: 'Horas extras 100%' },
  ADICIONAL_NOTURNO: { codigo: 'ADIC_NOT', descricao: 'Adicional noturno' },
  INSALUBRIDADE: { codigo: 'INSALUB', descricao: 'Insalubridade' },
  PERICULOSIDADE: { codigo: 'PERICULOS', descricao: 'Periculosidade' },
  DSR_HE: { codigo: 'DSR_HE', descricao: 'DSR sobre horas extras' },
  FERIAS: { codigo: 'FERIAS', descricao: 'Férias' },
  TERCO_FERIAS: {
    codigo: 'TERCO_FER',
    descricao: 'Terço constitucional de férias',
  },
  ABONO_FERIAS: { codigo: 'ABONO_FER', descricao: 'Abono de férias' },
  SALARIO_FAMILIA: { codigo: 'SAL_FAMIL', descricao: 'Salário-família' },
  AFASTAMENTO_EMPRESA: {
    codigo: 'AFAST_EMP',
    descricao: 'Afastamento pago pela empresa',
  },
  SALARIO_MATERNIDADE: {
    codigo: 'SAL_MATERN',
    descricao: 'Salário-maternidade',
  },
  INDENIZADO: { codigo: 'INDENIZADO', descricao: 'Indenizado' },
  INSS: { codigo: 'INSS', descricao: 'INSS' },
  IRRF: { codigo: 'IRRF', descricao: 'Imposto de renda retido na fonte' },
  PENSAO: { codigo: 'PENSAO', descricao: 'Pensão alimentícia' },
  FALTA: { codigo: 'FALTA', descricao: 'Falta injustificada' },
  DSR_FALTA: { codigo: 'DSR_FALTA', descricao: 'DSR sobre falta' },
  VT: { codigo: 'VT', descricao: 'Vale-transporte' },
  BENEFICIO: { codigo: 'BENEFICIO', descricao: 'Benefício' },
  ADIANTAMENTO: { codigo: 'ADIANTAM', descricao: 'Adiantamento salarial' },
  DESCONTO_UNIFORME: { codigo: 'DESC_UNIF', descricao: 'Desconto de uniforme' },
  DESCONTO_PLANO_SAUDE: {
    codigo: 'DESC_PLAN',
    descricao: 'Desconto de plano de saúde',
  },
  DESCONTO_OUTROS: { codigo: 'DESC_OUTR', descricao: 'Outros descontos' },
  ESTORNO_FOLHA: { codigo: 'ESTORNO', descricao: 'Estorno de folha' },
  DECIMO_1A_PARCELA: {
    codigo: 'DEC_1A',
    descricao: '13º salário - 1ª parcela',
  },
  DECIMO_2A_PARCELA: {
    codigo: 'DEC_2A',
    descricao: '13º salário - 2ª parcela',
  },
  DECIMO_PROPORCIONAL: {
    codigo: 'DEC_PROP',
    descricao: '13º salário proporcional',
  },
  DECIMO_INSS: { codigo: 'DEC_INSS', descricao: 'INSS sobre 13º salário' },
  DECIMO_IRRF: { codigo: 'DEC_IRRF', descricao: 'IRRF sobre 13º salário' },
  FERIAS_VENCIDAS: { codigo: 'FER_VENC', descricao: 'Férias vencidas' },
  FERIAS_PROPORCIONAIS: {
    codigo: 'FER_PROP',
    descricao: 'Férias proporcionais',
  },
  AVISO_INDENIZADO: {
    codigo: 'AVISO_IND',
    descricao: 'Aviso prévio indenizado',
  },
  AVISO_DESCONTADO: {
    codigo: 'AVISO_DESC',
    descricao: 'Aviso prévio descontado',
  },
  SALDO_SALARIO: { codigo: 'SALDO_SAL', descricao: 'Saldo de salário' },
};

export function rotuloDaVerba(codigo: string): RotuloVerba | undefined {
  return Object.hasOwn(ROTULOS, codigo)
    ? ROTULOS[codigo as CodigoVerba]
    : undefined;
}
