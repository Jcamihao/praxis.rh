export const CODIGOS_PERIODICIDADE = [
  'PERIODICO_PADRAO',
  'PERIODICO_EXPOSTO',
] as const;
export type CodigoPeriodicidade = (typeof CODIGOS_PERIODICIDADE)[number];

export type LinhaPeriodicidade = {
  codigo: CodigoPeriodicidade;
  mesesValidade: number;
};

export type OverridePeriodicidade = {
  id: string;
  empresaClienteId: string;
  codigo: CodigoPeriodicidade;
  vigenteDesde: string;
  assinadoPorId: string;
  assinadoEm: string;
};

export type PeriodicidadeAplicavel = {
  aplicavel: LinhaPeriodicidade;
  overrides: OverridePeriodicidade[];
};

export type NovoOverridePeriodicidade = {
  empresaClienteId: string;
  codigo: CodigoPeriodicidade;
  vigenteDesde: string;
};

export const ROTULOS_PERIODICIDADE: Record<CodigoPeriodicidade, string> = {
  PERIODICO_PADRAO: 'Periódico padrão',
  PERIODICO_EXPOSTO: 'Periódico exposto',
};

export function rotuloValidade(meses: number): string {
  return `${meses} ${meses === 1 ? 'mês' : 'meses'}`;
}
