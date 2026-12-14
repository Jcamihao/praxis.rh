import { somenteDigitos } from './cpf';

const TAMANHO_PIS = 11;
const PESOS_PIS = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const BLOCOS_MASCARA = [3, 5, 2, 1];
const SEPARADORES_MASCARA = ['', '.', '.', '-'];

/** PIS/NIT: 11 dígitos, dígito verificador módulo 11, sem sequência repetida. */
export function pisValido(valor: string): boolean {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== TAMANHO_PIS || /^(\d)\1{10}$/.test(digitos)) {
    return false;
  }
  return digitoVerificadorPis(digitos) === Number(digitos[10]);
}

/** Máscara enquanto digita: 000.00000.00-0. */
export function mascararPis(valor: string): string {
  const digitos = somenteDigitos(valor).slice(0, TAMANHO_PIS);
  let inicio = 0;
  return BLOCOS_MASCARA.reduce((texto, tamanho, indice) => {
    const bloco = digitos.slice(inicio, inicio + tamanho);
    inicio += tamanho;
    return bloco ? texto + SEPARADORES_MASCARA[indice] + bloco : texto;
  }, '');
}

function digitoVerificadorPis(digitos: string): number {
  const soma = PESOS_PIS.reduce(
    (total, peso, indice) => total + Number(digitos[indice]) * peso,
    0,
  );
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}
