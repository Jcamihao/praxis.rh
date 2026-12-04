const TAMANHO_CPF = 11;

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** Máscara enquanto digita: 000.000.000-00, sem passar de 11 dígitos. */
export function mascararCpf(valor: string): string {
  const digitos = somenteDigitos(valor).slice(0, TAMANHO_CPF);
  if (digitos.length <= 3) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
  if (digitos.length <= 9)
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
}

export function cpfValido(valor: string): boolean {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== TAMANHO_CPF || /^(\d)\1{10}$/.test(digitos))
    return false;
  return (
    digitoVerificador(digitos, 9) === Number(digitos[9]) &&
    digitoVerificador(digitos, 10) === Number(digitos[10])
  );
}

function digitoVerificador(digitos: string, posicoes: number): number {
  const soma = [...digitos.slice(0, posicoes)].reduce(
    (total, digito, indice) => total + Number(digito) * (posicoes + 1 - indice),
    0,
  );
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}
