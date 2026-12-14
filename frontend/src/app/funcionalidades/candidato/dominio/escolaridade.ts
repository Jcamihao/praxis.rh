export const ESCOLARIDADES = [
  'ANALFABETO',
  'FUNDAMENTAL_INCOMPLETO',
  'FUNDAMENTAL_COMPLETO',
  'MEDIO_INCOMPLETO',
  'MEDIO_COMPLETO',
  'SUPERIOR_INCOMPLETO',
  'SUPERIOR_COMPLETO',
  'POS_GRADUACAO',
  'MESTRADO',
  'DOUTORADO',
] as const;

export type Escolaridade = (typeof ESCOLARIDADES)[number];

export const ROTULOS_ESCOLARIDADE: Record<Escolaridade, string> = {
  ANALFABETO: 'Analfabeto',
  FUNDAMENTAL_INCOMPLETO: 'Ensino fundamental incompleto',
  FUNDAMENTAL_COMPLETO: 'Ensino fundamental completo',
  MEDIO_INCOMPLETO: 'Ensino médio incompleto',
  MEDIO_COMPLETO: 'Ensino médio completo',
  SUPERIOR_INCOMPLETO: 'Ensino superior incompleto',
  SUPERIOR_COMPLETO: 'Ensino superior completo',
  POS_GRADUACAO: 'Pós-graduação',
  MESTRADO: 'Mestrado',
  DOUTORADO: 'Doutorado',
};

export function ehEscolaridade(valor: string): valor is Escolaridade {
  return (ESCOLARIDADES as readonly string[]).includes(valor);
}
