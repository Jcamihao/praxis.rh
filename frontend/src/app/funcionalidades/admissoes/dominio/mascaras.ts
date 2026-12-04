/** Máscara só para exibir: o valor guardado continua com dígitos. Sem dígitos suficientes, volta como veio. */
function apenasDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

export function formatarCpf(cpf: string | null): string | null {
  if (!cpf) return cpf;
  const digitos = apenasDigitos(cpf);
  if (digitos.length !== 11) return cpf;
  return digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

export function formatarTelefone(telefone: string | null): string | null {
  if (!telefone) return telefone;
  const digitos = apenasDigitos(telefone);
  if (digitos.length === 11)
    return digitos.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  if (digitos.length === 10)
    return digitos.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  return telefone;
}
