import { somenteDigitos } from '../../../compartilhado/dominio/digitos';

export function mascararTelefone(valor: string): string {
  const digitos = somenteDigitos(valor).slice(0, 11);
  const ddd = digitos.slice(0, 2);
  if (digitos.length <= 2) return digitos.length ? '(' + digitos : '';
  if (digitos.length <= 6) return '(' + ddd + ') ' + digitos.slice(2);
  if (digitos.length <= 10) {
    return '(' + ddd + ') ' + digitos.slice(2, 6) + '-' + digitos.slice(6);
  }
  return '(' + ddd + ') ' + digitos.slice(2, 7) + '-' + digitos.slice(7);
}
