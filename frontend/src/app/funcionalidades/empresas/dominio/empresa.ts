/** Empresa-cliente (CONTRATO-R1 §3.1). O CNPJ chega só com dígitos. */
export type Empresa = {
  id: string;
  nome: string;
  cnpj: string;
  criadoEm: string;
};

export type NovaEmpresa = {
  nome: string;
  cnpj: string;
};

const TAMANHO_CNPJ = 14;
const LIMITE_NOME = 120;

export function apenasDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}

export function formatarCnpj(cnpj: string): string {
  const digitos = apenasDigitos(cnpj);
  if (digitos.length !== TAMANHO_CNPJ) return cnpj;
  return digitos.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    '$1.$2.$3/$4-$5',
  );
}

/** Confere só o formato. Dígito verificador e duplicidade são do servidor. */
export function validarNovaEmpresa(dados: NovaEmpresa): string | null {
  const nome = dados.nome.trim();
  if (!nome) return 'Informe o nome da empresa.';
  if (nome.length > LIMITE_NOME)
    return `Use até ${LIMITE_NOME} caracteres no nome.`;
  if (apenasDigitos(dados.cnpj).length !== TAMANHO_CNPJ)
    return 'CNPJ inválido. Confira os números.';
  return null;
}
