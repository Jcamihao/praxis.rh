/** Empresa do grupo (CONTRATO-R1 §3.1). O CNPJ chega só com dígitos. */
export type Empresa = {
  id: string;
  nome: string;
  cnpj: string;
  criadoEm: string;
  /** Vem em GET /empresas/:id (perfilContabil). Opcional: a lista não traz o perfil. */
  perfilContabil?: PerfilContabilLido | null;
};

export type PerfilContabilLido = {
  regimeTributario: string | null;
  grauRisco: number | null;
  fap: string | null;
  convencaoPadraoId: string | null;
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

/** Máscara de digitação 00.000.000/0000-00: aceita colar com ou sem pontuação e corta em 14 dígitos. */
export function mascararCnpj(texto: string): string {
  const c = apenasDigitos(texto).slice(0, TAMANHO_CNPJ);
  let saida = c.slice(0, 2);
  if (c.length > 2) saida += '.' + c.slice(2, 5);
  if (c.length > 5) saida += '.' + c.slice(5, 8);
  if (c.length > 8) saida += '/' + c.slice(8, 12);
  if (c.length > 12) saida += '-' + c.slice(12);
  return saida;
}

export type ErrosNovaEmpresa = { nome: string | null; cnpj: string | null };

/** Confere só o formato, campo a campo. Dígito verificador e duplicidade são do servidor. */
export function validarCamposNovaEmpresa(dados: NovaEmpresa): ErrosNovaEmpresa {
  const nome = dados.nome.trim();
  return {
    nome: !nome
      ? 'Informe o nome da empresa.'
      : nome.length > LIMITE_NOME
        ? `Use até ${LIMITE_NOME} caracteres no nome.`
        : null,
    cnpj:
      apenasDigitos(dados.cnpj).length !== TAMANHO_CNPJ
        ? 'CNPJ inválido. Confira os números.'
        : null,
  };
}

/** Primeira mensagem de erro de formato (nome primeiro), ou null. */
export function validarNovaEmpresa(dados: NovaEmpresa): string | null {
  const erros = validarCamposNovaEmpresa(dados);
  return erros.nome ?? erros.cnpj;
}
