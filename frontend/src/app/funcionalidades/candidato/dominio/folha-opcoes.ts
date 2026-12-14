export const TIPOS_CONTA = ['CORRENTE', 'POUPANCA', 'SALARIO'] as const;
export type TipoConta = (typeof TIPOS_CONTA)[number];

export const ROTULOS_TIPO_CONTA: Record<TipoConta, string> = {
  CORRENTE: 'Conta corrente',
  POUPANCA: 'Poupança',
  SALARIO: 'Conta salário',
};

export const PARENTESCOS_DEPENDENTE = [
  'FILHO',
  'ENTEADO',
  'CONJUGE',
  'COMPANHEIRO',
  'PAI_MAE',
  'OUTRO',
] as const;
export type ParentescoDependente = (typeof PARENTESCOS_DEPENDENTE)[number];

export const ROTULOS_PARENTESCO: Record<ParentescoDependente, string> = {
  FILHO: 'Filho(a)',
  ENTEADO: 'Enteado(a)',
  CONJUGE: 'Cônjuge',
  COMPANHEIRO: 'Companheiro(a)',
  PAI_MAE: 'Pai/Mãe',
  OUTRO: 'Outro',
};

export function ehTipoConta(valor: string): valor is TipoConta {
  return (TIPOS_CONTA as readonly string[]).includes(valor);
}

export function ehParentesco(valor: string): valor is ParentescoDependente {
  return (PARENTESCOS_DEPENDENTE as readonly string[]).includes(valor);
}
