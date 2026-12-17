import { ErroDeUso } from './criar-escritorio';

export const DIAS_MINIMO = 1;
export const DIAS_MAXIMO = 365;
const DIAS_INTEIRO = /^\d+$/;

// Inteiro de 1 a 365 digitado no terminal. A mensagem cita so a regra, nunca o valor digitado.
export function lerDiasDoTeste(texto: string | undefined): number {
  const limpo = texto?.trim() ?? '';
  const dias = DIAS_INTEIRO.test(limpo) ? Number(limpo) : NaN;
  if (!Number.isInteger(dias) || dias < DIAS_MINIMO || dias > DIAS_MAXIMO) {
    throw new ErroDeUso(
      `dias do teste invalido: use ${DIAS_MINIMO} a ${DIAS_MAXIMO}`,
    );
  }
  return dias;
}
