import { somenteDigitos } from '../../../compartilhado/dominio/digitos';

const PESOS_PRIMEIRO_DIGITO = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_SEGUNDO_DIGITO = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const TAMANHO_CNPJ = 14;

function digitoVerificador(digitos: string, pesos: readonly number[]): number {
  const soma = pesos.reduce(
    (total, peso, posicao) => total + Number(digitos[posicao]) * peso,
    0,
  );
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export function cnpjValido(valor: string): boolean {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== TAMANHO_CNPJ || /^(\d)\1{13}$/.test(digitos)) {
    return false;
  }
  return (
    digitoVerificador(digitos, PESOS_PRIMEIRO_DIGITO) === Number(digitos[12]) &&
    digitoVerificador(digitos, PESOS_SEGUNDO_DIGITO) === Number(digitos[13])
  );
}

export function mascararCnpj(valor: string): string {
  return somenteDigitos(valor)
    .slice(0, TAMANHO_CNPJ)
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}
