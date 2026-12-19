import { UnprocessableEntityException } from '@nestjs/common';

// Pesos dos dois digitos verificadores (Receita Federal). O primeiro pesa os digitos sem o DV.
const PESOS_CPF: [number[], number[]] = [
  [10, 9, 8, 7, 6, 5, 4, 3, 2],
  [11, 10, 9, 8, 7, 6, 5, 4, 3, 2],
];
const PESOS_CNPJ: [number[], number[]] = [
  [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
];

// Mascara e espacos saem. Qualquer outra coisa (letra, simbolo) fica e reprova o formato.
function soDigitos(valor: string): string {
  return valor.replace(/[\s.\-/]/g, '');
}

function digitoVerificador(digitos: number[], pesos: number[]): number {
  const soma = digitos.reduce((total, d, i) => total + d * pesos[i], 0);
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

// Devolve so os digitos quando o documento e valido; nulo quando nao e.
function conferir(
  valor: string,
  tamanho: number,
  pesos: [number[], number[]],
): string | null {
  const texto = soDigitos(valor);
  if (!new RegExp(`^\\d{${tamanho}}$`).test(texto)) return null;
  if (/^(\d)\1+$/.test(texto)) return null;
  const digitos = [...texto].map(Number);
  const [dv1, dv2] = [
    digitoVerificador(digitos.slice(0, tamanho - 2), pesos[0]),
    digitoVerificador(digitos.slice(0, tamanho - 1), pesos[1]),
  ];
  return dv1 === digitos[tamanho - 2] && dv2 === digitos[tamanho - 1]
    ? texto
    : null;
}

// A mensagem nunca traz o valor digitado.
function recusar(mensagem: string): never {
  throw new UnprocessableEntityException(mensagem);
}

export function validarCpf(valor: string): string {
  return conferir(valor, 11, PESOS_CPF) ?? recusar('cpf invalido');
}

export function validarCnpj(valor: string): string {
  return conferir(valor, 14, PESOS_CNPJ) ?? recusar('cnpj invalido');
}

export function cpfValido(valor: string): boolean {
  return conferir(valor, 11, PESOS_CPF) !== null;
}

export function cnpjValido(valor: string): boolean {
  return conferir(valor, 14, PESOS_CNPJ) !== null;
}
