import { LIMITE_INFERIOR } from './holerite-constantes';

export function cabeNoEspaco(yAtual: number, altura: number): boolean {
  return yAtual - altura >= LIMITE_INFERIOR;
}
