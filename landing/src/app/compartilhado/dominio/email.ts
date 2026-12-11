const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validarEmail(valor: string): string {
  const texto = valor.trim();
  if (!texto) return 'Informe um e-mail.';
  if (!EMAIL_VALIDO.test(texto)) return 'E-mail inválido. Confira o endereço.';
  return '';
}
