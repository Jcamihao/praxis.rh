const CPF_DIGITOS = 11;
const CNPJ_DIGITOS = 14;

// Mascara do projeto: 3 asteriscos, 3 digitos (4o a 6o), 3 digitos (7o a 9o), 2 asteriscos.
// CPF ausente ou sem 11 digitos devolve null: quem chama recusa o holerite.
export function mascararCpf(cpf: string | null): string | null {
  const digitos = (cpf ?? '').replace(/\D/g, '');
  if (digitos.length !== CPF_DIGITOS) return null;
  return `***.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-**`;
}

export function formatarCnpj(cnpj: string): string | null {
  const digitos = cnpj.replace(/\D/g, '');
  if (digitos.length !== CNPJ_DIGITOS) return null;
  return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12)}`;
}
